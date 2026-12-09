import {
  REVIEWER_ROLES,
  REVIEW_QUEUE_ROLES,
  ROLES,
  idSchema,
  reviewSchema,
  toDateOnly,
  type ReviewQueueItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { notifyUsers } from "@/modules/notifications/service";

/**
 * Approve a submission or ask for changes. Each decision is a new review row; the newest one
 * is the submission's state.
 */
export async function createReview(
  user: AuthenticatedUser | null | undefined,
  submissionId: string,
  input: unknown
): Promise<{ id: string }> {
  assertHasRole(user, ROLES);
  const submission = await prisma.submission.findUnique({
    where: { id: idSchema.parse(submissionId) },
    select: { id: true, projectId: true, submittedById: true, periodStart: true, periodEnd: true, project: { select: { code: true } }, supersededBy: { select: { id: true } } },
  });
  if (!submission) throw new ApiError(404, "not_found", "Submission not found.");

  const actor = await assertProjectAccess(user, submission.projectId, ROLES);
  assertHasRole(actor, REVIEWER_ROLES);
  const data = reviewSchema.parse(input);
  if (submission.supersededBy) {
    throw new ProjectInputError("This submission was corrected. Review the newest version instead.");
  }

  return prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: { submissionId: submission.id, reviewerId: actor.id, ...data },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "review",
      entityId: review.id,
      action: "review",
      after: { submissionId: submission.id, projectId: submission.projectId, ...data },
    });
    if (submission.submittedById !== actor.id) {
      const approved = data.decision === "APPROVED";
      await notifyUsers(tx, [submission.submittedById], {
        projectId: submission.projectId,
        kind: "REVIEW",
        title: approved ? "Progress update approved" : "Changes requested on your update",
        body: `${submission.project.code} · ${toDateOnly(submission.periodStart)} to ${toDateOnly(submission.periodEnd)}${data.comment ? ` · ${data.comment}` : ""}`,
        href: `/projects/${submission.projectId}/submissions/${submission.id}`,
      });
    }
    return { id: review.id };
  });
}

/** Submissions nobody has reviewed yet, oldest first, in the projects the reviewer can see. */
export async function listReviewQueue(
  user: AuthenticatedUser | null | undefined
): Promise<ReviewQueueItem[]> {
  assertHasRole(user, REVIEW_QUEUE_ROLES);
  const rows = await prisma.submission.findMany({
    where: {
      reviews: { none: {} },
      supersededBy: { is: null },
      project: user.role === "admin" ? {} : { members: { some: { userId: user.id } } },
    },
    orderBy: { submittedAt: "asc" },
    include: {
      project: { select: { code: true, name: true } },
      submittedBy: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    submissionId: row.id,
    projectId: row.projectId,
    projectCode: row.project.code,
    projectName: row.project.name,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    submittedAt: row.submittedAt.toISOString(),
    submittedByName: row.submittedBy.name,
    isCorrection: row.supersedesId !== null,
  }));
}
