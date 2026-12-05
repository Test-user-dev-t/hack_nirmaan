import {
  assertHasRole,
  assertProjectAccess,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { ROLES } from "@/lib/validation";
import { today } from "./dates";
import { computeMilestoneStatus, nextMilestoneDate } from "./status";
import { idSchema } from "./validation";

function uniqueNames(funding: { grant: { partner: { name: string } } }[]): string[] {
  return [...new Set(funding.map((row) => row.grant.partner.name))];
}

/** Admins see every project; everyone else only projects they are a member of. */
export async function listProjects(
  user: AuthenticatedUser | null | undefined,
  currentDate: Date = today()
) {
  assertHasRole(user, ROLES);
  const projects = await prisma.project.findMany({
    where: user.role === "admin" ? {} : { members: { some: { userId: user.id } } },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
      milestones: { select: { targetDate: true } },
    },
  });

  return projects.map((project) => ({
    id: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    partners: uniqueNames(project.funding),
    nextMilestoneDate: nextMilestoneDate(
      project.milestones.map((milestone) => milestone.targetDate),
      currentDate
    ),
  }));
}

/** Full project view. Rejects users outside the project; returns null if it does not exist. */
export async function getProjectDetail(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  currentDate: Date = today()
) {
  await assertProjectAccess(user, projectId, ROLES);
  const id = idSchema.safeParse(projectId);
  if (!id.success) return null;

  const project = await prisma.project.findUnique({
    where: { id: id.data },
    include: {
      funding: {
        orderBy: { createdAt: "asc" },
        include: { grant: { include: { partner: true } } },
      },
      members: {
        orderBy: { user: { name: "asc" } },
        include: { user: { select: { name: true, email: true, role: true } } },
      },
      milestones: { orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }] },
      kpis: {
        orderBy: { name: "asc" },
        include: {
          milestone: { select: { title: true } },
          commitments: {
            orderBy: { version: "desc" },
            include: { changedBy: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!project) return null;

  return {
    ...project,
    partners: uniqueNames(project.funding),
    milestones: project.milestones.map((milestone) => ({
      ...milestone,
      status: computeMilestoneStatus(milestone.targetDate, currentDate),
    })),
    kpis: project.kpis.map((kpi) => ({
      ...kpi,
      // Versions are sorted newest first: the first one is the current commitment.
      current: kpi.commitments[0] ?? null,
    })),
  };
}

export type ProjectDetail = NonNullable<Awaited<ReturnType<typeof getProjectDetail>>>;

/** Choices for the create-project form. Only for roles allowed to create projects. */
export async function getCreateProjectOptions(
  user: AuthenticatedUser | null | undefined
) {
  assertHasRole(user, ["admin", "partnership"]);
  const [grants, users] = await Promise.all([
    prisma.donorGrant.findMany({
      orderBy: [{ partner: { name: "asc" } }, { title: "asc" }],
      select: { id: true, title: true, partner: { select: { name: true } } },
    }),
    prisma.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, role: true },
    }),
  ]);
  return {
    grants: grants.map((grant) => ({
      id: grant.id,
      label: `${grant.partner.name}: ${grant.title}`,
    })),
    users,
  };
}
