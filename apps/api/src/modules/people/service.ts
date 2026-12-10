import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import {
  ADMIN_ROLES,
  MANAGER_ROLES,
  ROLES,
  createPersonSchema,
  disableUserSchema,
  idSchema,
  isStaffRole,
  parseRole,
  updateUserRoleSchema,
  type PeopleOptions,
  type StaffMemberSummary,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { assertNotLastPartnershipManager } from "@/modules/projects/members";

/** Serialize account changes that can reduce the number of active admins. */
async function lockAdminChanges(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('people:active-admins'))`;
}

/** Ensure at least one active admin remains before removing or demoting an admin account. */
async function assertAnotherActiveAdminExists(
  tx: Prisma.TransactionClient,
  excludedUserId: string,
  message: string
): Promise<void> {
  const remaining = await tx.user.count({
    where: { role: "admin", disabledAt: null, id: { not: excludedUserId } },
  });
  if (remaining === 0) {
    throw new ApiError(409, "conflict", message);
  }
}

/** Sites and funders to choose from, plus staff accounts and external users. */
export async function getPeopleOptions(
  user: AuthenticatedUser | null | undefined
): Promise<PeopleOptions> {
  assertHasRole(user, ADMIN_ROLES);
  const [sites, partners, field, contacts, staffRows, unassigned] = await Promise.all([
    prisma.site.findMany({
      where: { archivedAt: null },
      orderBy: [{ project: { name: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, projectId: true, project: { select: { name: true } } },
    }),
    prisma.partner.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.projectMember.findMany({
      where: { role: "FIELD" },
      orderBy: { createdAt: "asc" },
      select: {
        user: { select: { id: true, name: true, email: true, disabledAt: true } },
        site: { select: { name: true } },
        project: { select: { name: true } },
      },
    }),
    prisma.partnerContact.findMany({
      where: { revokedAt: null },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        canSeeFinancials: true,
        user: { select: { id: true, name: true, email: true, disabledAt: true } },
        partner: { select: { name: true } },
      },
    }),
    prisma.user.findMany({
      where: { role: { in: [...ROLES] } },
      orderBy: [{ createdAt: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        disabledAt: true,
        disabledReason: true,
        createdAt: true,
        _count: { select: { projectMemberships: { where: { role: { not: "VIEWER" } } } } },
      },
    }),
    prisma.user.findMany({
      where: {
        OR: [
          { role: "field", projectMemberships: { none: { role: "FIELD" } } },
          { role: "donor", partnerContacts: { none: { revokedAt: null } } },
        ],
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, role: true, disabledAt: true },
    }),
  ]);

  const staff: StaffMemberSummary[] = [];
  for (const row of staffRows) {
    const parsed = parseRole(row.role);
    if (!parsed || !isStaffRole(parsed)) continue;
    staff.push({
      id: row.id,
      name: row.name,
      email: row.email,
      role: parsed,
      disabledAt: row.disabledAt?.toISOString() ?? null,
      disabledReason: row.disabledReason ?? null,
      projectCount: row._count.projectMemberships,
      createdAt: row.createdAt.toISOString(),
    });
  }

  return {
    sites: sites.map((s) => ({
      id: s.id,
      name: s.name,
      projectId: s.projectId,
      projectName: s.project.name,
    })),
    partners,
    people: [
      ...field.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        role: "field" as const,
        scope: `${m.site?.name ?? "No site"}, ${m.project.name}`,
        disabledAt: m.user.disabledAt?.toISOString() ?? null,
      })),
      ...contacts.map((c) => ({
        id: c.user.id,
        name: c.user.name,
        email: c.user.email,
        role: "donor" as const,
        scope: `${c.partner.name}${c.canSeeFinancials ? " (can see money)" : ""}`,
        contactId: c.id,
        disabledAt: c.user.disabledAt?.toISOString() ?? null,
      })),
      ...unassigned.map(({ disabledAt, role, ...row }) => ({
        ...row,
        role: role === "field" ? "field" as const : "donor" as const,
        scope: role === "field" ? "No site assigned" : "No active funder contact",
        disabledAt: disabledAt?.toISOString() ?? null,
      })),
    ],
    staff,
  };
}

/** Explicit assignments for staff and field coordinators, or project links via active funder contacts. */
export async function listPersonProjects(user: AuthenticatedUser, userId: unknown) {
  assertHasRole(user, ADMIN_ROLES);
  const id = idSchema.parse(userId);
  const person = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (!person) throw new ApiError(404, "not_found", "User not found.");

  const projectFields = { id: true, code: true, name: true } satisfies Prisma.ProjectSelect;
  if (person.role === "donor") {
    const projects = await prisma.project.findMany({
      where: { funding: { some: { grant: { partner: { contacts: { some: { userId: id, revokedAt: null } } } } } } },
      select: projectFields,
      orderBy: { code: "asc" },
    });
    return { projects: projects.map((project) => ({ ...project, role: null, siteName: null })) };
  }

  const assignments = await prisma.projectMember.findMany({
    where: { userId: id, role: { not: "VIEWER" } },
    select: { role: true, site: { select: { name: true } }, project: { select: projectFields } },
    orderBy: { project: { code: "asc" } },
  });
  return { projects: assignments.map(({ project, role, site }) => ({
    ...project, role, siteName: site?.name ?? null,
  })) };
}

/**
 * Create a staff account, a field coordinator with their site, or a funder contact with their partner.
 * Admin only. No email is sent; the admin passes the password on.
 */
export async function createPerson(
  user: AuthenticatedUser | null | undefined,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  assertHasRole(user, ADMIN_ROLES);
  const data = createPersonSchema.parse(input);
  if (data.role === "field") {
    const site = await prisma.site.findFirst({
      where: { id: data.siteId, projectId: data.projectId, archivedAt: null },
      select: { id: true },
    });
    if (!site) throw new ProjectInputError("That site is not part of the chosen project.", "siteId");
  } else if (
    data.role === "donor" &&
    !(await prisma.partner.findUnique({ where: { id: data.partnerId }, select: { id: true } }))
  ) {
    throw new ProjectInputError("That funder no longer exists.", "partnerId");
  }

  const id = randomUUID();
  const password = await hashPassword(data.password);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: { id, name: data.name, email: data.email, emailVerified: true, role: data.role },
      });
      await tx.account.create({
        data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password },
      });
      if (data.role === "field") {
        const member = await tx.projectMember.create({
          data: { projectId: data.projectId, userId: id, role: "FIELD", siteId: data.siteId },
        });
        await writeAudit(tx, {
          actorId: user.id,
          entityType: "project_member",
          entityId: member.id,
          action: "create",
          after: {
            userId: id,
            email: data.email,
            role: "FIELD",
            projectId: data.projectId,
            siteId: data.siteId,
          },
          ...meta,
        });
      } else if (data.role === "donor") {
        const contact = await tx.partnerContact.create({
          data: {
            partnerId: data.partnerId,
            userId: id,
            canSeeFinancials: data.canSeeFinancials,
            invitedById: user.id,
          },
        });
        await writeAudit(tx, {
          actorId: user.id,
          entityType: "partner_contact",
          entityId: contact.id,
          action: "create",
          after: {
            userId: id,
            email: data.email,
            partnerId: data.partnerId,
            canSeeFinancials: data.canSeeFinancials,
          },
          ...meta,
        });
      } else {
        await writeAudit(tx, {
          actorId: user.id,
          entityType: "user",
          entityId: id,
          action: "create",
          after: { email: data.email, name: data.name, role: data.role },
          ...meta,
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectInputError("Someone with this email already has an account.", "email");
    }
    throw error;
  }
  return { id };
}

/** Change a staff member's org role. Prevents self-demotion and removing the last active admin. */
export async function updateStaffRole(
  user: AuthenticatedUser | null | undefined,
  targetUserId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; role: string }> {
  assertHasRole(user, ADMIN_ROLES);
  const targetId = idSchema.parse(targetUserId);
  const data = updateUserRoleSchema.parse(input);
  if (targetId === user.id) {
    throw new ProjectInputError("Ask another administrator to change your own role.");
  }

  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true, email: true, role: true, disabledAt: true },
    });
    if (!target) throw new ApiError(404, "not_found", "User not found.");

    const currentRole = parseRole(target.role);
    if (!currentRole || !isStaffRole(currentRole)) {
      throw new ProjectInputError(
        "External accounts (field coordinators and funder contacts) cannot be changed to staff roles."
      );
    }
    if (currentRole === data.role) {
      return { id: targetId, role: data.role };
    }
    if (currentRole === "admin" && data.role !== "admin" && !target.disabledAt) {
      await assertAnotherActiveAdminExists(
        tx,
        targetId,
        "Cannot demote the last active administrator."
      );
    }

    // Ops cannot manage projects, so moving a project's only manager there would strand it.
    if (!MANAGER_ROLES.includes(data.role)) await assertNotLastPartnershipManager(tx, targetId);

    await tx.user.update({ where: { id: targetId }, data: { role: data.role } });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "user",
      entityId: targetId,
      action: "role_change",
      before: { role: currentRole, email: target.email },
      after: { role: data.role, email: target.email },
      ...meta,
    });
    return { id: targetId, role: data.role };
  });
}

/** Soft-disable a user account and revoke all active sessions immediately. */
export async function disableUser(
  user: AuthenticatedUser | null | undefined,
  targetUserId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; disabledAt: string }> {
  assertHasRole(user, ADMIN_ROLES);
  const targetId = idSchema.parse(targetUserId);
  const data = disableUserSchema.parse(input);
  if (targetId === user.id) {
    throw new ProjectInputError("You cannot disable your own account.");
  }

  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true, email: true, role: true, disabledAt: true },
    });
    if (!target) throw new ApiError(404, "not_found", "User not found.");
    if (target.disabledAt) {
      throw new ApiError(409, "conflict", "This account is already disabled.");
    }
    if (target.role === "admin") {
      await assertAnotherActiveAdminExists(
        tx,
        targetId,
        "Cannot disable the last active administrator."
      );
    }

    await assertNotLastPartnershipManager(tx, targetId);

    const now = new Date();
    await tx.user.update({
      where: { id: targetId },
      data: { disabledAt: now, disabledReason: data.reason, disabledById: user.id },
    });
    await tx.session.deleteMany({ where: { userId: targetId } });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "user",
      entityId: targetId,
      action: "disable",
      before: { disabledAt: null },
      after: { disabledAt: now.toISOString(), reason: data.reason, email: target.email },
      ...meta,
    });
    return { id: targetId, disabledAt: now.toISOString() };
  });
}

/** Re-enable a disabled user account. */
export async function enableUser(
  user: AuthenticatedUser | null | undefined,
  targetUserId: string,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; disabledAt: null }> {
  assertHasRole(user, ADMIN_ROLES);
  const targetId = idSchema.parse(targetUserId);

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetId },
      select: { id: true, email: true, disabledAt: true, disabledReason: true },
    });
    if (!target) throw new ApiError(404, "not_found", "User not found.");
    if (!target.disabledAt) {
      throw new ApiError(409, "conflict", "This account is already active.");
    }

    await tx.user.update({
      where: { id: targetId },
      data: { disabledAt: null, disabledReason: null, disabledById: null },
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "user",
      entityId: targetId,
      action: "enable",
      before: {
        disabledAt: target.disabledAt.toISOString(),
        reason: target.disabledReason,
      },
      after: { disabledAt: null, email: target.email },
      ...meta,
    });
    return { id: targetId, disabledAt: null };
  });
}

/** Revoke a funder contact's partner access and clear active sessions if no active grant links remain. */
export async function revokePartnerContact(
  user: AuthenticatedUser | null | undefined,
  contactId: string,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; revokedAt: string }> {
  assertHasRole(user, ADMIN_ROLES);
  const targetContactId = idSchema.parse(contactId);

  return prisma.$transaction(async (tx) => {
    const contact = await tx.partnerContact.findUnique({
      where: { id: targetContactId },
      select: { id: true, userId: true, partnerId: true, revokedAt: true },
    });
    if (!contact) throw new ApiError(404, "not_found", "Funder contact not found.");
    if (contact.revokedAt) {
      throw new ApiError(409, "conflict", "This funder contact is already revoked.");
    }

    const now = new Date();
    await tx.partnerContact.update({
      where: { id: targetContactId },
      data: { revokedAt: now },
    });
    const remainingContacts = await tx.partnerContact.count({
      where: { userId: contact.userId, revokedAt: null },
    });
    if (remainingContacts === 0) {
      await tx.session.deleteMany({ where: { userId: contact.userId } });
    }
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "partner_contact",
      entityId: targetContactId,
      action: "revoke",
      before: { revokedAt: null },
      after: {
        revokedAt: now.toISOString(),
        userId: contact.userId,
        partnerId: contact.partnerId,
      },
      ...meta,
    });
    return { id: targetContactId, revokedAt: now.toISOString() };
  });
}
