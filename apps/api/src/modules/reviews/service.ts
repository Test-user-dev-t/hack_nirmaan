import type { Prisma } from "@prisma/client";
import type { PageRequest } from "@/lib/pagination";
import {
  REVIEWER_ROLES,
  PARTNERSHIP_VIEW_ROLES,
  idSchema,
  reviewSchema,
  toDateOnly,
  type ReviewQueueItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { reviewDone } from "@/modules/notifications/events";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  AuthorizationError,
  assertHasRole,
  assertProjectAccess,
  staffProjectFilter,
  type AuthenticatedUser,
} from "@/lib/permissions";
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
  assertHasRole(user, REVIEWER_ROLES);
  const submission = await prisma.submission.findUnique({
    where: { id: idSchema.parse(submissionId) },
    select: {
      id: true,
      projectId: true,
      submittedById: true,
      submittedBy: { select: { role: true } },
      periodStart: true,
      periodEnd: true,
      project: { select: { code: true } },
      supersededBy: { select: { id: true } },
      checks: { where: { decision: "PASSED" }, take: 1, select: { id: true, checkerId: true } },
    },
  });
  if (!submission) throw new ApiError(404, "not_found", "Submission not found.");

  const actor = await assertProjectAccess(user, submission.projectId, REVIEWER_ROLES);
  if (submission.submittedById === actor.id) {
    throw new AuthorizationError("Maker-checker control: you cannot review your own submission.");
  }
  const data = reviewSchema.parse(input);
  if (submission.supersededBy) {
    throw new ProjectInputError("This submission was corrected. Review the newest version instead.");
  }
  // The person who made the first check cannot also give the final review of the same update.
  if (submission.checks.some((check) => check.checkerId === actor.id)) {
    throw new AuthorizationError("Maker-checker control: you made the first check of this update, so someone else must review it.");
  }
  // A field update must pass the operations manager's first check before the final review.
  if (submission.submittedBy.role === "field" && submission.checks.length === 0) {
    throw new ProjectInputError("This field update needs the operations manager's first check before it can be reviewed.");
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
    if (submission.submittedBy.role !== "field") {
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
  }).then(async (saved) => {
    if (submission.submittedBy.role === "field") await reviewDone({
      projectId: submission.projectId,
      submissionId: submission.id,
      submittedById: submission.submittedById,
      approved: data.decision === "APPROVED",
    });
    return saved;
  });
}

function reviewQueueWhere(user: AuthenticatedUser): Prisma.SubmissionWhereInput {
  return {
      reviews: { none: {} },
      supersededBy: { is: null },
      submittedById: { not: user.id },
      // Not updates this reviewer first-checked themselves.
      checks: { none: { checkerId: user.id } },
      // Field updates appear here only once they have passed the first check.
      OR: [{ submittedBy: { role: { not: "field" } } }, { checks: { some: { decision: "PASSED" } } }],
      project: staffProjectFilter(user),
  };
}

export async function countReviewQueue(user: AuthenticatedUser | null | undefined): Promise<number> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  return prisma.submission.count({ where: reviewQueueWhere(user) });
}

/** Submissions nobody has reviewed yet, oldest first, in the projects the reviewer can see. */
export async function listReviewQueue(
  user: AuthenticatedUser | null | undefined,
  page?: PageRequest
): Promise<ReviewQueueItem[]> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  const rows = await prisma.submission.findMany({
    where: reviewQueueWhere(user),
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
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
