import type { CheckDecision, ReviewDecision } from "@prisma/client";
import type { SubmissionState } from "@nirman/shared";

/** Newest review first, so index 0 decides the state. */
export const latestReview = {
  orderBy: [{ decidedAt: "desc" as const }, { id: "desc" as const }],
  take: 1,
  select: { decision: true, decidedAt: true },
};

/** The first check of a field update, newest first. It never makes an update count as approved. */
export const latestCheck = {
  orderBy: [{ checkedAt: "desc" as const }, { id: "desc" as const }],
  take: 1,
  select: { decision: true, comment: true },
};

/**
 * A final review decides the state. Before one exists, a first check that asked for changes
 * shows as "changes requested"; a passed first check is still "submitted", waiting for review.
 */
export function submissionState(
  reviews: { decision: ReviewDecision }[],
  checks: { decision: CheckDecision }[] = []
): SubmissionState {
  const decision = reviews[0]?.decision;
  if (!decision) return checks[0]?.decision === "CHANGES_REQUESTED" ? "changes_requested" : "submitted";
  return decision === "APPROVED" ? "approved" : "changes_requested";
}

