import { toDateOnly, MANAGER_ROLES, ROLES } from "@nirman/shared";
import type { CreateProjectOptions, ProjectDetail, ProjectListItem } from "@nirman/shared";
import type { CommitmentVersion } from "@prisma/client";
import {
  assertHasRole,
  assertProjectAccess,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { parseRole } from "@nirman/shared";
import { computeMilestoneStatus, nextMilestoneDate } from "./status";
import { today } from "./today";
import { idSchema } from "@nirman/shared";
import { loadApprovedProgress } from "@/modules/progress/approved-data";

function uniqueNames(funding: { grant: { partner: { name: string } } }[]): string[] {
  return [...new Set(funding.map((row) => row.grant.partner.name))];
}

function toCommitment(row: CommitmentVersion & { changedBy: { name: string } }) {
  return {
    id: row.id,
    version: row.version,
    targetValue: row.targetValue.toString(),
    deadline: toDateOnly(row.deadline),
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    changedByName: row.changedBy.name,
  };
}

/** Admins see every project; everyone else only projects they are a member of. */
export async function listProjects(
  user: AuthenticatedUser | null | undefined,
  currentDate: Date = today()
): Promise<ProjectListItem[]> {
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

  return projects.map((project) => {
    const next = nextMilestoneDate(
      project.milestones.map((milestone) => milestone.targetDate),
      currentDate
    );
    return {
      id: project.id,
      code: project.code,
      name: project.name,
      status: project.status,
      partners: uniqueNames(project.funding),
      nextMilestoneDate: next ? toDateOnly(next) : null,
    };
  });
}

/** Full project view. Rejects users outside the project; returns null if it does not exist. */
export async function getProjectDetail(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  currentDate: Date = today()
): Promise<ProjectDetail | null> {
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
        include: { user: { select: { name: true, email: true } } },
      },
      sites: { orderBy: { name: "asc" }, select: { id: true, name: true } },
      milestones: {
        orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }],
        include: {
          activities: {
            orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }],
            include: {
              owner: { select: { id: true, name: true } },
              site: { select: { id: true, name: true } },
            },
          },
        },
      },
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

  const approved = await loadApprovedProgress(project.id);

  return {
    id: project.id,
    code: project.code,
    name: project.name,
    description: project.description,
    status: project.status,
    startDate: toDateOnly(project.startDate),
    endDate: toDateOnly(project.endDate),
    partners: uniqueNames(project.funding),
    funding: project.funding.map((row) => ({
      grantId: row.grantId,
      partnerName: row.grant.partner.name,
      grantTitle: row.grant.title,
      currency: row.grant.currency,
      amount: row.amount.toString(),
    })),
    members: project.members.map((member) => ({
      id: member.id,
      name: member.user.name,
      email: member.user.email,
      role: member.role,
    })),
    sites: project.sites,
    milestones: project.milestones.map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      description: milestone.description,
      targetDate: toDateOnly(milestone.targetDate),
      status: computeMilestoneStatus(milestone.targetDate, currentDate),
      isComplete: milestone.activities.length > 0 && milestone.activities.every((activity) => approved.activityStates.get(activity.id) === "COMPLETED"),
      activities: milestone.activities.map((activity) => ({
        id: activity.id,
        title: activity.title,
        ownerId: activity.ownerId,
        ownerName: activity.owner?.name ?? null,
        startDate: activity.startDate ? toDateOnly(activity.startDate) : null,
        dueDate: activity.dueDate ? toDateOnly(activity.dueDate) : null,
        budgetAmount: activity.budgetAmount?.toString() ?? null,
        siteId: activity.siteId,
        siteName: activity.site?.name ?? null,
        expectedEvidence: activity.expectedEvidence,
        status: approved.activityStates.get(activity.id) ?? null,
      })),
    })),
    kpis: project.kpis.map((kpi) => {
      // Versions are sorted newest first: the first one is the current commitment.
      const commitments = kpi.commitments.map(toCommitment);
      return {
        id: kpi.id,
        name: kpi.name,
        unit: kpi.unit,
        type: kpi.type,
        aggregation: kpi.aggregation,
        frequency: kpi.frequency,
        milestoneTitle: kpi.milestone?.title ?? null,
        current: commitments[0] ?? null,
        commitments,
      };
    }),
  };
}

/** Choices for the create-project form. Only for roles allowed to create projects. */
export async function getCreateProjectOptions(
  user: AuthenticatedUser | null | undefined
): Promise<CreateProjectOptions> {
  assertHasRole(user, MANAGER_ROLES);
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
    users: users.map((row) => ({ ...row, role: parseRole(row.role) ?? "ops" })),
  };
}
