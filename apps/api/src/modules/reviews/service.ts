import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { plainSearch, type PageRequest } from "@/lib/pagination";
import {
  REVIEWER_ROLES,
  ROLES,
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
    select: {
      id: true,
      projectId: true,
    submittedById: true,
      submittedBy: { select: { role: true } },
    supersededBy: { select: { id: true } },
      checks: { where: { decision: "PASSED" }, take: 1, select: { id: true, checkerId: true } },
    },
  });
  if (!submission) throw new ApiError(404, "not_found", "Submission not found.");

  const actor = await assertProjectAccess(user, submission.projectId, ROLES);
  assertHasRole(actor, REVIEWER_ROLES);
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
    return { id: review.id };
  }).then(async (saved) => {
    await reviewDone({
      projectId: submission.projectId,
      submissionId: submission.id,
    submittedById: submission.submittedById,
      approved: data.decision === "APPROVED",
    });
    return saved;
  });
}

export const queueFiltersSchema = z.object({
  project: idSchema.optional(),
  programme: idSchema.optional(),
  age: z.enum(["recent", "week", "fortnight"]).optional(),
  q: z.string().trim().max(100).optional(),
});

type QueueFilters = z.infer<typeof queueFiltersSchema>;

const DAY_MS = 86_400_000;

function reviewQueueWhere(user: AuthenticatedUser, filters: QueueFilters = {}, now = Date.now()): Prisma.SubmissionWhereInput {
  const weekAgo = new Date(now - 7 * DAY_MS);
  const age = filters.age === "recent" ? { gt: weekAgo }
    : filters.age === "week" ? { lte: weekAgo }
    : filters.age === "fortnight" ? { lte: new Date(now - 14 * DAY_MS) }
    : undefined;
  const terms = (filters.q ?? "").split(/\s+/).filter(Boolean).map((term) => {
    const contains = { contains: plainSearch(term), mode: "insensitive" } as const;
    return { OR: [{ project: { name: contains } }, { project: { code: contains } }, { submittedBy: { name: contains } }] };
  });
  return {
    AND: terms,
    reviews: { none: {} },
    supersededBy: { is: null },
    submittedById: { not: user.id },
    // Not updates this reviewer first-checked themselves.
    checks: { none: { checkerId: user.id } },
    // Field updates appear here only once they have passed the first check.
    OR: [{ submittedBy: { role: { not: "field" } } }, { checks: { some: { decision: "PASSED" } } }],
    project: { ...staffProjectFilter(user), id: filters.project, programTemplateId: filters.programme },
    submittedAt: age,
  };
}

export async function reviewQueueProjects(user: AuthenticatedUser) {
  return prisma.project.findMany({
    where: { ...staffProjectFilter(user), submissions: { some: {} } },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, programTemplate: { select: { id: true, name: true } } },
  });
}

export async function countReviewQueue(
  user: AuthenticatedUser | null | undefined, filters?: QueueFilters, now?: number
): Promise<number> {
  assertHasRole(user, REVIEWER_ROLES);
  return prisma.submission.count({ where: reviewQueueWhere(user, filters, now) });
}

/** Submissions nobody has reviewed yet, oldest first, in the projects the reviewer can see. */
export async function listReviewQueue(
  user: AuthenticatedUser | null | undefined,
  page?: PageRequest,
  filters?: QueueFilters,
  now = Date.now()
): Promise<(ReviewQueueItem & { waitingDays: number })[]> {
  assertHasRole(user, REVIEWER_ROLES);
  const rows = await prisma.submission.findMany({
    where: reviewQueueWhere(user, filters, now),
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
    waitingDays: Math.max(0, Math.floor((now - row.submittedAt.getTime()) / DAY_MS)),
    submittedByName: row.submittedBy.name,
    isCorrection: row.supersedesId !== null,
  }));
}
