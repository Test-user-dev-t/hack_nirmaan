import type { ReviewDecision } from "@prisma/client";
import type { Baseline, SubmissionState } from "@nirman/shared";
import { prisma } from "@/lib/db";

/** Newest review first, so index 0 decides the state. */
export const latestReview = {
  orderBy: [{ decidedAt: "desc" as const }, { id: "desc" as const }],
  take: 1,
  select: { decision: true },
};

export function submissionState(reviews: { decision: ReviewDecision }[]): SubmissionState {
  const decision = reviews[0]?.decision;
  if (!decision) return "submitted";
  return decision === "APPROVED" ? "approved" : "changes_requested";
}

/**
 * Latest approved value of every CUMULATIVE KPI, per site. "Latest" is by period end, then
 * submission time. A submission stops counting once a correction of it has been approved.
 */
export async function latestApprovedBaselines(projectId: string): Promise<Baseline[]> {
  const submissions = await prisma.submission.findMany({
    where: { projectId },
    orderBy: [{ periodEnd: "desc" }, { submittedAt: "desc" }],
    select: {
      id: true,
      supersedesId: true,
      reviews: latestReview,
      kpiValues: {
        where: { kpi: { aggregation: "CUMULATIVE" } },
        select: { kpiId: true, siteId: true, value: true },
      },
    },
  });
  const approved = submissions.filter((row) => submissionState(row.reviews) === "approved");

  const corrects = new Map(submissions.map((row) => [row.id, row.supersedesId]));
  const replaced = new Set<string>();
  for (const row of approved) {
    for (let id = row.supersedesId; id; id = corrects.get(id) ?? null) replaced.add(id);
  }

  const baselines = new Map<string, Baseline>();
  for (const row of approved.filter((item) => !replaced.has(item.id))) {
    for (const { kpiId, siteId, value } of row.kpiValues) {
      const key = `${kpiId}|${siteId ?? ""}`;
      if (!baselines.has(key)) baselines.set(key, { kpiId, siteId, value: value.toString() });
    }
  }
  return [...baselines.values()];
}
