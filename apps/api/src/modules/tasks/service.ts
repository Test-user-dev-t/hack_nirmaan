import type { Prisma } from "@prisma/client";
import {
  ORG_WIDE_ROLES,
  createTaskSchema,
  idSchema,
  roleSchema,
  taskQuerySchema,
  taskStatusUpdateSchema,
  toDateOnly,
  type TaskDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectInputAccess, AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

export const TASK_CREATOR_ROLES = ["partnership", "ops"] as const;
export const TASK_PARTICIPANT_ROLES = [...TASK_CREATOR_ROLES, "field"] as const;

const person = { select: { id: true, name: true, role: true } } as const;
export const latestTaskEvent = {
  orderBy: { id: "desc" },
  take: 1,
  select: { status: true, createdAt: true },
} as const satisfies Prisma.Task$eventsArgs;

const taskDetails = {
  project: { select: { name: true } },
  assignee: person,
  createdBy: person,
  events: latestTaskEvent,
} satisfies Prisma.TaskInclude;

type TaskDetails = Prisma.TaskGetPayload<{ include: typeof taskDetails }>;

function toTaskDto(task: TaskDetails): TaskDto {
  const event = task.events[0];
  return {
    id: task.id,
    projectId: task.projectId,
    projectName: task.project.name,
    title: task.title,
    description: task.description,
    assignee: { ...task.assignee, role: roleSchema.parse(task.assignee.role) },
    createdBy: { ...task.createdBy, role: roleSchema.parse(task.createdBy.role) },
    dueDate: toDateOnly(task.dueDate),
    priority: task.priority,
    status: event?.status ?? "TODO",
    milestoneId: task.milestoneId,
    activityId: task.activityId,
    createdAt: task.createdAt.toISOString(),
    updatedAt: (event?.createdAt ?? task.createdAt).toISOString(),
  };
}

export function taskParticipantFilter(userId: string): Prisma.TaskWhereInput {
  return { OR: [{ assigneeId: userId }, { createdById: userId }] };
}

export async function listTasks(
  user: AuthenticatedUser,
  input: { projectId?: unknown }
): Promise<{ items: TaskDto[] }> {
  await assertProjectInputAccess(user, input.projectId, [...ORG_WIDE_ROLES, ...TASK_PARTICIPANT_ROLES]);
  const project = user.role === "field" ? await fieldTaskProjects(user.id) : staffProjectFilter(user);
  const { scope, projectId, status } = taskQuerySchema.parse(input);
  const participant = scope === "assigned" ? { assigneeId: user.id } : { createdById: user.id };
  const rows = await prisma.task.findMany({
    where: {
      project,
      ...(projectId ? { projectId } : {}),
      ...(ORG_WIDE_ROLES.includes(user.role) ? {} : participant),
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    include: taskDetails,
  });
  const items = rows.map(toTaskDto);
  return { items: status ? items.filter((item) => item.status === status) : items };
}

async function fieldTaskProjects(userId: string): Promise<Prisma.ProjectWhereInput> {
  const memberships = await prisma.projectMember.findMany({
    where: { userId, role: "FIELD", siteId: { not: null } },
    select: { projectId: true, site: { select: { projectId: true } } },
  });
  const ids = memberships.filter((row) => row.projectId === row.site?.projectId).map((row) => row.projectId);
  return { id: { in: ids } };
}

async function validateTaskLinks(
  tx: Prisma.TransactionClient,
  data: ReturnType<typeof createTaskSchema.parse>,
  assigneeSiteId: string | null
): Promise<void> {
  if (data.milestoneId) {
    const milestone = await tx.milestone.findFirst({
      where: { id: data.milestoneId, projectId: data.projectId },
      select: { id: true },
    });
    if (!milestone) throw new ProjectInputError("Choose a milestone from this project.", "milestoneId");
  }
  if (data.activityId) {
    const activity = await tx.activity.findFirst({
      where: {
        id: data.activityId,
        archivedAt: null,
        milestone: { projectId: data.projectId, id: data.milestoneId },
        ...(assigneeSiteId ? { OR: [{ siteId: null }, { siteId: assigneeSiteId }, { ownerId: data.assigneeId }] } : {}),
      },
      select: { id: true },
    });
    if (!activity) throw new ProjectInputError("Choose an active activity that belongs to the project, milestone and assignee's scope.", "activityId");
  }
}

export async function createTask(
  user: AuthenticatedUser,
  input: { projectId?: unknown },
  meta: AuditRequestMeta
): Promise<TaskDto> {
  await assertProjectInputAccess(user, input?.projectId, TASK_CREATOR_ROLES);
  const data = createTaskSchema.parse(input);
  const assigneeRole = user.role === "partnership" ? "ops" : "field";

  return prisma.$transaction(async (tx) => {
    const member = await tx.projectMember.findFirst({
      where: {
        projectId: data.projectId,
        userId: data.assigneeId,
        user: { role: assigneeRole, disabledAt: null },
        ...(assigneeRole === "field"
          ? { role: "FIELD", site: { projectId: data.projectId, archivedAt: null } }
          : { siteId: null }),
      },
      select: { siteId: true },
    });
    if (!member) throw new ProjectInputError("Choose an active assignee with the required role on this project.", "assigneeId");
    await validateTaskLinks(tx, data, member.siteId);

    const task = await tx.task.create({
      data: { ...data, createdById: user.id, events: { create: { actorId: user.id, status: "TODO" } } },
      include: taskDetails,
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "task",
      entityId: task.id,
      action: "assign",
      after: { ...data, dueDate: toDateOnly(data.dueDate), status: "TODO" },
      ...meta,
    });
    return toTaskDto(task);
  });
}

export async function updateTaskStatus(
  user: AuthenticatedUser,
  taskId: string,
  input: unknown,
  meta: AuditRequestMeta
): Promise<TaskDto> {
  assertHasRole(user, TASK_PARTICIPANT_ROLES);
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { projectId: true, assigneeId: true, createdById: true },
  });
  if (!task) throw new ApiError(404, "not_found", "Task not found.");
  await assertProjectInputAccess(user, task.projectId, TASK_PARTICIPANT_ROLES);
  if (task.assigneeId !== user.id && task.createdById !== user.id) {
    throw new AuthorizationError("Only the assignee or creator can update this task.");
  }
  const id = idSchema.parse(taskId);
  const data = taskStatusUpdateSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    // Serialize the read of the previous event and the append for this task.
    await tx.$queryRaw`SELECT id FROM "task" WHERE id = ${id} FOR NO KEY UPDATE`;
    const previous = await tx.taskEvent.findFirst({
      where: { taskId: id },
      orderBy: { id: "desc" },
      select: { status: true },
    });
    await tx.taskEvent.create({ data: { ...data, taskId: id, actorId: user.id, createdAt: new Date() } });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "task",
      entityId: id,
      action: "change",
      before: { status: previous?.status ?? "TODO" },
      after: data,
      ...meta,
    });
    return toTaskDto(await tx.task.findUniqueOrThrow({ where: { id }, include: taskDetails }));
  });
}
