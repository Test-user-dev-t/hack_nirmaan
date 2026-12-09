import type { PageRequest } from "@/lib/pagination";
import type { Prisma } from "@prisma/client";
import {
  OPERATIONAL_STAFF_ROLES,
  ROLES,
  commentSchema,
  formatDate,
  idSchema,
  type CommentDto,
  type CommentTarget,
  type CommentsResponse,
} from "@nirman/shared";
import { writeAudit } from "@/lib/audit";
import { blockerResolved } from "@/modules/notifications/events";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { notifyUsers, projectMemberIds } from "@/modules/notifications/service";

const commentInclude = {
  author: { select: { name: true } },
  site: { select: { name: true } },
  resolvedBy: { select: { name: true } },
  milestone: { select: { id: true, title: true } },
  activity: { select: { id: true, title: true } },
  submission: { select: { id: true, periodStart: true, periodEnd: true } },
} satisfies Prisma.CommentInclude;

type CommentRow = Prisma.CommentGetPayload<{ include: typeof commentInclude }>;

function submissionLabel(row: { periodStart: Date; periodEnd: Date }): string {
  return `Submission ${formatDate(row.periodStart)} to ${formatDate(row.periodEnd)}`;
}

function targetOf(row: CommentRow): CommentTarget {
  if (row.submission) {
    return { kind: "submission", id: row.submission.id, label: submissionLabel(row.submission) };
  }
  if (row.activity) return { kind: "activity", id: row.activity.id, label: `Activity: ${row.activity.title}` };
  if (row.milestone) return { kind: "milestone", id: row.milestone.id, label: `Milestone: ${row.milestone.title}` };
  return { kind: "milestone", id: "", label: "Whole project" }; // older project-level comments
}

function toDto(row: CommentRow): CommentDto {
  return {
    id: row.id,
    body: row.body,
    isBlocker: row.isBlocker,
    authorName: row.author.name,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    resolvedByName: row.resolvedBy?.name ?? null,
    target: targetOf(row),
    siteName: row.site?.name ?? null,
  };
}

/**
 * Comments on one submission, or (without submissionId) on the project's milestones and
 * activities. Open blockers first, then newest first.
 */
export async function listComments(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  submissionId?: string,
  page?: PageRequest
): Promise<CommentsResponse & { total: number }> {
  await assertProjectAccess(user, projectId, ROLES);
  const id = idSchema.parse(projectId);

  let targets: CommentTarget[];
  let where: Prisma.CommentWhereInput;
  if (submissionId) {
    const submission = await prisma.submission.findFirst({
      where: { id: idSchema.parse(submissionId), projectId: id },
      select: { id: true, periodStart: true, periodEnd: true },
    });
    if (!submission) throw new ProjectInputError("That submission is not part of this project.");
    targets = [{ kind: "submission", id: submission.id, label: "This submission" }];
    where = { projectId: id, submissionId: submission.id };
  } else {
    const milestones = await prisma.milestone.findMany({
      where: { projectId: id },
      orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }],
      select: { id: true, title: true, activities: { where: { archivedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true, title: true } } },
    });
    targets = milestones.flatMap((milestone) => [
      { kind: "milestone" as const, id: milestone.id, label: `Milestone: ${milestone.title}` },
      ...milestone.activities.map((activity) => ({
        kind: "activity" as const,
        id: activity.id,
        label: `Activity: ${activity.title}`,
      })),
    ]);
    where = { projectId: id, submissionId: null };
  }

  const rows = await prisma.comment.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: commentInclude,
  });
  const comments = rows.map(toDto);
  const openBlocker = (c: CommentDto) => (c.isBlocker && !c.resolvedAt ? 0 : 1);
  comments.sort((a, b) => openBlocker(a) - openBlocker(b));
  // Open blockers come first on page one, so the page is cut after sorting.
  return { comments: page ? comments.slice(page.offset, page.offset + page.limit) : comments, targets, total: comments.length };
}

/** Any project member may comment. The target must belong to the same project. */
export async function createComment(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, OPERATIONAL_STAFF_ROLES);
  const id = idSchema.parse(projectId);
  const data = commentSchema.parse(input);

  const inProject = data.submissionId
    ? await prisma.submission.count({ where: { id: data.submissionId, projectId: id } })
    : data.milestoneId
      ? await prisma.milestone.count({ where: { id: data.milestoneId, projectId: id } })
      : await prisma.activity.count({ where: { id: data.activityId ?? "", milestone: { projectId: id } } });
  if (inProject === 0) {
    throw new ProjectInputError("Choose something from this project to comment on.", "target");
  }

  return prisma.$transaction(async (tx) => {
    const comment = await tx.comment.create({ data: { ...data, projectId: id, authorId: actor.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "comment",
      entityId: comment.id,
      action: "create",
      after: { projectId: id, ...data },
    });
    const memberIds = await projectMemberIds(tx, id, actor.id);
    const targetPath = data.submissionId
      ? `/projects/${id}/submissions/${data.submissionId}`
      : `/projects/${id}?tab=milestones`;
    await notifyUsers(tx, memberIds, {
      projectId: id,
      kind: data.isBlocker ? "BLOCKER" : "COMMENT",
      title: data.isBlocker ? "A project blocker was reported" : "New project discussion",
      body: data.body.slice(0, 240),
      href: targetPath,
    });
    return { id: comment.id };
  });
}

/** Mark a comment or blocker as dealt with. The comment text itself is never changed. */
export async function resolveComment(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  commentId: string
): Promise<{ resolvedAt: string }> {
  const actor = await assertProjectAccess(user, projectId, OPERATIONAL_STAFF_ROLES);
  const id = idSchema.parse(projectId);
  const commentKey = idSchema.parse(commentId);

  return prisma.$transaction(async (tx) => {
    const resolvedAt = new Date();
    const { count } = await tx.comment.updateMany({
      where: { id: commentKey, projectId: id, resolvedAt: null },
      data: { resolvedAt, resolvedById: actor.id },
    });
    if (count === 0) {
      const exists = await tx.comment.count({ where: { id: commentKey, projectId: id } });
      throw new ProjectInputError(exists ? "This comment is already resolved." : "Comment not found.");
    }
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "comment",
      entityId: commentKey,
      action: "resolve",
      before: { resolvedAt: null },
      after: { resolvedAt: resolvedAt.toISOString(), resolvedById: actor.id },
    });
    return { resolvedAt: resolvedAt.toISOString() };
  }).then(async (saved) => {
    // A blocker a field agent raised: tell them it was sorted.
    const raised = await prisma.comment.findUnique({ where: { id: commentKey }, select: { isBlocker: true, author: { select: { id: true, role: true } } } });
    if (raised?.isBlocker && raised.author.role === "field") await blockerResolved(id, commentKey, raised.author.id);
    return saved;
  });
}
