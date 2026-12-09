import { Prisma, type ProjectRole } from "@prisma/client";
import {
  assertHasRole,
  assertProjectAccess,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { writeAudit } from "@/lib/audit";
import { assertGrantCovers } from "@/modules/partners/allocation";
import { prisma } from "@/lib/db";
import { ProjectInputError } from "./errors";
import { notifyUsers } from "@/modules/notifications/service";
import {
  MANAGER_ROLES,
  ACTIVITY_PLANNER_ROLES,
  addKpiSchema,
  addMilestoneSchema,
  changeTargetSchema,
  createProjectSchema,
  idSchema,
  parseRole,
  saveActivitySchema,
  toDateOnly,
} from "@nirman/shared";

export const INITIAL_COMMITMENT_REASON = "Initial commitment";

function projectRoleFor(userRole: string): ProjectRole {
  const role = parseRole(userRole);
  if (role === "field") return "FIELD_AGENT";
  return role === "ops" ? "OPS_MANAGER" : "PARTNERSHIP_MANAGER";
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

/** Turn a unique-constraint failure into a message the user can act on. */
async function onDuplicate<T>(
  work: Promise<T>,
  message: string,
  field?: string
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isUniqueViolation(error)) throw new ProjectInputError(message, field);
    throw error;
  }
}

function commitmentJson(commitment: {
  version: number;
  targetValue: Prisma.Decimal;
  deadline: Date;
  reason: string;
}): Prisma.InputJsonObject {
  return {
    version: commitment.version,
    targetValue: commitment.targetValue.toString(),
    deadline: toDateOnly(commitment.deadline),
    reason: commitment.reason,
  };
}

export async function createProject(
  user: AuthenticatedUser | null | undefined,
  input: unknown
): Promise<{ id: string }> {
  assertHasRole(user, MANAGER_ROLES);
  const data = createProjectSchema.parse(input);

  // A non-admin creator must be a member, or they would lose access to their own project.
  const memberIds = new Set(data.memberIds);
  if (user.role !== "admin") memberIds.add(user.id);

  const [grant, members] = await Promise.all([
    prisma.donorGrant.findUnique({ where: { id: data.grantId } }),
    prisma.user.findMany({
      where: { id: { in: [...memberIds] } },
      select: { id: true, role: true },
    }),
  ]);
  if (!grant) {
    throw new ProjectInputError("That partner grant no longer exists.", "grantId");
  }
  if (members.length !== memberIds.size) {
    throw new ProjectInputError("One of the chosen members no longer exists.", "memberIds");
  }

  return onDuplicate(
    prisma.$transaction(async (tx) => {
      await assertGrantCovers(tx, grant.id, null, data.fundingAmount, "fundingAmount");
      const project = await tx.project.create({
        data: {
          code: data.code,
          name: data.name,
          description: data.description,
          startDate: data.startDate,
          endDate: data.endDate,
          createdById: user.id,
          funding: { create: { grantId: grant.id, amount: data.fundingAmount } },
          members: {
            create: members.map((member) => ({
              userId: member.id,
              role: projectRoleFor(member.role),
            })),
          },
        },
      });
      await writeAudit(tx, {
        actorId: user.id,
        entityType: "project",
        entityId: project.id,
        action: "create",
        after: {
          code: project.code,
          name: project.name,
          description: project.description,
          status: project.status,
          startDate: toDateOnly(project.startDate),
          endDate: toDateOnly(project.endDate),
          grantId: grant.id,
          fundingAmount: data.fundingAmount,
          memberIds: members.map((member) => member.id),
        },
      });
      return { id: project.id };
    }),
    "A project with this code already exists.",
    "code"
  );
}

export async function addMilestone(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, ACTIVITY_PLANNER_ROLES);
  const id = idSchema.parse(projectId);
  const data = addMilestoneSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const sortOrder = (await tx.milestone.count({ where: { projectId: id } })) + 1;
    const milestone = await tx.milestone.create({
      data: { ...data, projectId: id, sortOrder },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "milestone",
      entityId: milestone.id,
      action: "create",
      after: {
        projectId: id,
        title: milestone.title,
        description: milestone.description,
        targetDate: toDateOnly(milestone.targetDate),
      },
    });
    return { id: milestone.id };
  });
}

/** Add a planned activity under a milestone, with an optional project member owner and site. */
export async function addActivity(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  milestoneId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, ACTIVITY_PLANNER_ROLES);
  const projectKey = idSchema.parse(projectId);
  const milestoneKey = idSchema.parse(milestoneId);
  const data = saveActivitySchema.parse(input);
  const milestone = await prisma.milestone.findFirst({
    where: { id: milestoneKey, projectId: projectKey },
    select: { id: true },
  });
  if (!milestone) throw new ProjectInputError("That milestone is not part of this project.");

  if (data.ownerId) {
    const member = await prisma.projectMember.count({ where: { projectId: projectKey, userId: data.ownerId } });
    if (!member) throw new ProjectInputError("Choose a member of this project.", "ownerId");
  }
  if (data.siteId) {
    const site = await prisma.site.count({ where: { id: data.siteId, projectId: projectKey } });
    if (!site) throw new ProjectInputError("Choose a site from this project.", "siteId");
  }

  return prisma.$transaction(async (tx) => {
    const sortOrder = (await tx.activity.count({ where: { milestoneId: milestoneKey } })) + 1;
    const activity = await tx.activity.create({ data: { ...data, milestoneId: milestoneKey, sortOrder } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "activity",
      entityId: activity.id,
      action: "create",
      after: { projectId: projectKey, milestoneId: milestoneKey, ...data },
    });
    if (data.ownerId && data.ownerId !== actor.id) {
      await notifyUsers(tx, [data.ownerId], {
        projectId: projectKey,
        kind: "PLAN",
        title: "You were assigned an activity",
        body: data.title,
        href: `/projects/${projectKey}?tab=milestones`,
      });
    }
    return { id: activity.id };
  });
}

/** Update planning details for an activity. Submitted progress remains append-only. */
export async function updateActivity(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  activityId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, ACTIVITY_PLANNER_ROLES);
  const projectKey = idSchema.parse(projectId);
  const activityKey = idSchema.parse(activityId);
  const data = saveActivitySchema.parse(input);
  const activity = await prisma.activity.findFirst({
    where: { id: activityKey, milestone: { projectId: projectKey } },
    select: { id: true, milestoneId: true, title: true, ownerId: true, startDate: true, dueDate: true, budgetAmount: true, siteId: true, expectedEvidence: true },
  });
  if (!activity) throw new ProjectInputError("That activity is not part of this project.");

  if (data.ownerId) {
    const member = await prisma.projectMember.count({ where: { projectId: projectKey, userId: data.ownerId } });
    if (!member) throw new ProjectInputError("Choose a member of this project.", "ownerId");
  }
  if (data.siteId) {
    const site = await prisma.site.count({ where: { id: data.siteId, projectId: projectKey } });
    if (!site) throw new ProjectInputError("Choose a site from this project.", "siteId");
  }

  return prisma.$transaction(async (tx) => {
    await tx.activity.update({ where: { id: activityKey }, data });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "activity",
      entityId: activityKey,
      action: "update_plan",
      before: {
        milestoneId: activity.milestoneId,
        title: activity.title,
        ownerId: activity.ownerId,
        startDate: activity.startDate ? toDateOnly(activity.startDate) : null,
        dueDate: activity.dueDate ? toDateOnly(activity.dueDate) : null,
        budgetAmount: activity.budgetAmount?.toString() ?? null,
        siteId: activity.siteId,
        expectedEvidence: activity.expectedEvidence,
      },
      after: { projectId: projectKey, ...data },
    });
    if (data.ownerId && data.ownerId !== actor.id && data.ownerId !== activity.ownerId) {
      await notifyUsers(tx, [data.ownerId], {
        projectId: projectKey,
        kind: "PLAN",
        title: "You were assigned an activity",
        body: data.title,
        href: `/projects/${projectKey}?tab=milestones`,
      });
    }
    return { id: activityKey };
  });
}

/** Create a KPI together with commitment version 1. */
export async function addKpi(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const id = idSchema.parse(projectId);
  const { targetValue, deadline, ...definition } = addKpiSchema.parse(input);

  if (definition.milestoneId) {
    const milestone = await prisma.milestone.findFirst({
      where: { id: definition.milestoneId, projectId: id },
      select: { id: true },
    });
    if (!milestone) {
      throw new ProjectInputError("Choose a milestone from this project.", "milestoneId");
    }
  }

  return onDuplicate(
    prisma.$transaction(async (tx) => {
      const kpi = await tx.kpi.create({ data: { ...definition, projectId: id } });
      const commitment = await tx.commitmentVersion.create({
        data: {
          kpiId: kpi.id,
          version: 1,
          targetValue,
          deadline,
          reason: INITIAL_COMMITMENT_REASON,
          changedById: actor.id,
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "kpi",
        entityId: kpi.id,
        action: "create",
        after: { projectId: id, ...definition, commitment: commitmentJson(commitment) },
      });
      return { id: kpi.id };
    }),
    "This project already has a KPI with this name.",
    "name"
  );
}

/** Record a changed target as a NEW commitment version. Existing versions are never touched. */
export async function changeKpiTarget(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  kpiId: string,
  input: unknown
): Promise<{ version: number }> {
  const actor = await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const ids = { projectId: idSchema.parse(projectId), id: idSchema.parse(kpiId) };
  const data = changeTargetSchema.parse(input);

  // The KPI must belong to the project the user was just checked against.
  const kpi = await prisma.kpi.findFirst({ where: ids, select: { id: true } });
  if (!kpi) {
    throw new ProjectInputError("That KPI is not part of this project.");
  }

  return onDuplicate(
    prisma.$transaction(async (tx) => {
      const previous = await tx.commitmentVersion.findFirst({
        where: { kpiId: kpi.id },
        orderBy: { version: "desc" },
      });
      if (
        previous &&
        previous.targetValue.equals(data.targetValue) &&
        previous.deadline.getTime() === data.deadline.getTime()
      ) {
        throw new ProjectInputError(
          "Change the target or the deadline before saving.",
          "targetValue"
        );
      }
      const next = await tx.commitmentVersion.create({
        data: {
          ...data,
          kpiId: kpi.id,
          version: (previous?.version ?? 0) + 1,
          changedById: actor.id,
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "commitment_version",
        entityId: next.id,
        action: "change_target",
        before: previous ? commitmentJson(previous) : undefined,
        after: { kpiId: kpi.id, ...commitmentJson(next) },
      });
      return { version: next.version };
    }),
    "Someone else changed this target just now. Reload the page and try again."
  );
}
