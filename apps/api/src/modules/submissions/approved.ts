import type { ReviewDecision } from "@prisma/client";
import type { SubmissionState } from "@nirman/shared";

/** Newest review first, so index 0 decides the state. */
export const latestReview = {
  orderBy: [{ decidedAt: "desc" as const }, { id: "desc" as const }],
  take: 1,
  select: { decision: true, decidedAt: true },
};

export function submissionState(reviews: { decision: ReviewDecision }[]): SubmissionState {
  const decision = reviews[0]?.decision;
  if (!decision) return "submitted";
  return decision === "APPROVED" ? "approved" : "changes_requested";
}

