import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  FIELD_SETUP_ROLES,
  MANAGER_ROLES,
  ROLES,
  addProjectMemberSchema,
  assignableProjectRoleSchema,
  idSchema,
  isStaffRole,
  parseRole,
  type AddProjectMemberInput,
  type ProjectMemberCandidatesResponse,
  type ProjectMemberDto,
  type Role,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import { AuthorizationError, assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "./errors";

type AssignableProjectRole = AddProjectMemberInput["role"];

/** Which account roles may hold each assignable project role. */
const PROJECT_ROLE_ACCOUNTS: Record<AssignableProjectRole, Role[]> = {
  PARTNERSHIP_MANAGER: [...MANAGER_ROLES],
  OPS_MANAGER: ["admin", "ops"],
  FIELD: ["field"],
};

const candidateRoleQuerySchema = z.object({ role: assignableProjectRoleSchema });

function assertCanAssignRole(actor: AuthenticatedUser, role: AssignableProjectRole): void {
  if (actor.role === "ops" && role !== "FIELD") {
    throw new AuthorizationError("Operations managers can only assign field coordinators.");
  }
}

const activePartnershipManagers = {
  role: "PARTNERSHIP_MANAGER",
  user: { disabledAt: null, role: { in: [...MANAGER_ROLES] } },
} satisfies Prisma.ProjectMemberWhereInput;

/**
 * Refuse a change that would leave a project with no active Partnership Manager. Used when an
 * account is disabled or moved to a role that cannot manage projects.
 */
export async function assertNotLastPartnershipManager(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<void> {
  const held = await tx.projectMember.findMany({
    where: { userId, role: "PARTNERSHIP_MANAGER" },
    select: { projectId: true, project: { select: { code: true, name: true } } },
  });
  for (const { projectId, project } of held) {
    const others = await tx.projectMember.count({
      where: {
        ...activePartnershipManagers,
        projectId,
        userId: { not: userId },
      },
    });
    if (others === 0) {
      throw new ApiError(
        409,
        "conflict",
        `This person is the only Partnership Manager on ${project.code} · ${project.name}. Add another one first.`
      );
    }
  }
}

/** List every member assigned to a project along with their org role and optional site scope. */
export async function listProjectMembers(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<ProjectMemberDto[]> {
  assertHasRole(user, ROLES);
  const id = idSchema.parse(projectId);
  await assertProjectAccess(user, id, ROLES);

  const rows = await prisma.projectMember.findMany({
    where: { projectId: id },
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      projectId: true,
      userId: true,
      role: true,
      siteId: true,
      createdAt: true,
      site: { select: { name: true } },
      user: { select: { name: true, email: true, role: true, disabledAt: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    orgRole: parseRole(row.user.role) ?? "ops",
    projectRole: row.role,
    siteId: row.siteId,
    siteName: row.site?.name ?? null,
    disabledAt: row.user.disabledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** List active accounts eligible for a project role and still available to assign. */
export async function listProjectMemberCandidates(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  query: unknown
): Promise<ProjectMemberCandidatesResponse> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  const id = idSchema.parse(projectId);
  const { role } = candidateRoleQuerySchema.parse(query);
  assertCanAssignRole(actor, role);
  const page = parsePage(query);

  // Admins have organisation-wide access, so the access check alone cannot confirm existence.
  if (actor.role === "admin" && !(await prisma.project.findUnique({ where: { id }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "Project not found.");
  }

  const search = page.q ? plainSearch(page.q) : undefined;
  const where: Prisma.UserWhereInput = {
    role: { in: PROJECT_ROLE_ACCOUNTS[role] },
    disabledAt: null,
    projectMemberships: { none: { projectId: id } },
    ...(search && {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ],
    }),
  };
  const [candidates, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: page.offset,
      take: page.limit,
      select: { id: true, name: true, email: true },
    }),
    prisma.user.count({ where }),
  ]);
  return { candidates, page: pageInfo(page, total, candidates.length) };
}

/**
 * Assign an active user to a project. Staff hold project-wide roles; field coordinators
 * require a site that belongs to the project.
 */
export async function addProjectMember(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  assertHasRole(user, FIELD_SETUP_ROLES);
  const id = idSchema.parse(projectId);
  const actor = await assertProjectAccess(user, id, FIELD_SETUP_ROLES);
  const data = addProjectMemberSchema.parse(input);
  assertCanAssignRole(actor, data.role);

  try {
    return await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: data.userId },
        select: { id: true, email: true, role: true, disabledAt: true },
      });
      if (!target) throw new ApiError(404, "not_found", "User not found.");
      if (target.disabledAt) {
        throw new ProjectInputError("Disabled users cannot be added to a project.", "userId");
      }

      const targetRole = parseRole(target.role);
      if (data.role === "FIELD") {
        if (!targetRole || !PROJECT_ROLE_ACCOUNTS.FIELD.includes(targetRole)) {
          throw new ProjectInputError(
            "Only users with the field role can be added as site-scoped field coordinators.",
            "role"
          );
        }
        const site = await tx.site.findFirst({
          where: { id: data.siteId ?? "", projectId: id },
          select: { id: true },
        });
        if (!site) {
          throw new ProjectInputError("That site is not part of this project.", "siteId");
        }
      } else if (!targetRole || !isStaffRole(targetRole)) {
        throw new ProjectInputError(
          "Only Nirmaan staff can hold project-wide roles.",
          "userId"
        );
      } else if (!PROJECT_ROLE_ACCOUNTS[data.role].includes(targetRole)) {
        throw new ProjectInputError(
          "This person's role cannot hold that project role.",
          "role"
        );
      }

      const member = await tx.projectMember.create({
        data: {
          projectId: id,
          userId: target.id,
          role: data.role,
          siteId: data.siteId,
        },
        select: { id: true },
      });

      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "project_member",
        entityId: member.id,
        action: "create",
        after: {
          projectId: id,
          userId: target.id,
          email: target.email,
          role: data.role,
          siteId: data.siteId,
        },
        ...meta,
      });

      return { id: member.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ApiError(409, "conflict", "This user is already assigned to this project.");
    }
    throw error;
  }
}

/**
 * Remove a member from a project. Guards against leaving a project without a
 * Partnership Manager or a non-admin locking themselves out.
 */
export async function removeProjectMember(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  memberId: string,
  meta: AuditRequestMeta = {}
): Promise<{ removed: true }> {
  assertHasRole(user, FIELD_SETUP_ROLES);
  const id = idSchema.parse(projectId);
  const targetMemberId = idSchema.parse(memberId);
  const actor = await assertProjectAccess(user, id, FIELD_SETUP_ROLES);

  return prisma.$transaction(async (tx) => {
    const member = await tx.projectMember.findFirst({
      where: { id: targetMemberId, projectId: id },
      select: { id: true, userId: true, role: true, siteId: true },
    });
    if (!member) {
      throw new ApiError(404, "not_found", "Project member not found.");
    }
    if (actor.role === "ops" && member.role !== "FIELD") {
      throw new AuthorizationError("Operations managers can only remove field coordinators.");
    }
    if (member.userId === actor.id && actor.role !== "admin") {
      throw new ProjectInputError("You cannot remove yourself from a project.");
    }
    if (member.role === "PARTNERSHIP_MANAGER") {
      const remainingManagers = await tx.projectMember.count({
        where: {
          ...activePartnershipManagers,
          projectId: id,
          id: { not: targetMemberId },
        },
      });
      if (remainingManagers === 0) {
        throw new ApiError(
          409,
          "conflict",
          "A project must keep at least one Partnership Manager."
        );
      }
    }

    await tx.projectMember.delete({ where: { id: targetMemberId } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "project_member",
      entityId: targetMemberId,
      action: "remove",
      before: {
        projectId: id,
        userId: member.userId,
        role: member.role,
        siteId: member.siteId,
      },
      after: { removed: true },
      ...meta,
    });
    return { removed: true };
  });
}
