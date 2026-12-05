import { Prisma, type ActivityState, type KpiAggregation } from "@prisma/client";
import type { Baseline } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { latestReview, submissionState } from "@/modules/submissions/approved";

/**
 * Submissions that count towards progress: their latest review is "approved", and no approved
 * correction replaces them. Newest first (period end, then submission time).
 * With `until`, only periods ending on or before that date.
 */
export async function countableSubmissions(projectId: string, until?: Date) {
  const submissions = await prisma.submission.findMany({
    where: { projectId },
    orderBy: [{ periodEnd: "desc" }, { submittedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      supersedesId: true,
      periodStart: true,
      periodEnd: true,
      submittedAt: true,
      notes: true,
      reviews: latestReview,
      kpiValues: { select: { kpiId: true, siteId: true, value: true } },
      activityStates: { select: { activityId: true, state: true } },
    },
  });
  const approved = submissions.filter((row) => submissionState(row.reviews) === "approved");
  const corrects = new Map(submissions.map((row) => [row.id, row.supersedesId]));
  const replaced = new Set<string>();
  for (const row of approved) {
    for (let id = row.supersedesId; id; id = corrects.get(id) ?? null) replaced.add(id);
  }
  return approved.filter(
    (row) => !replaced.has(row.id) && (!until || row.periodEnd.getTime() <= until.getTime())
  );
}

export type CountableSubmission = Awaited<ReturnType<typeof countableSubmissions>>[number];

export interface ApprovedProgress {
  /** Per KPI: cumulative = sum over sites of the latest value; incremental = sum of all values. */
  achieved: Map<string, Prisma.Decimal>;
  /** Latest approved value per cumulative KPI and site. */
  baselines: Baseline[];
  /** Latest approved state per activity. */
  activityStates: Map<string, ActivityState>;
}

/** Pure: combine countable submissions (newest first) into progress figures. */
export function summarizeApproved(
  submissions: readonly Pick<CountableSubmission, "kpiValues" | "activityStates">[],
  kpis: readonly { id: string; aggregation: KpiAggregation }[]
): ApprovedProgress {
  const aggregation = new Map(kpis.map((kpi) => [kpi.id, kpi.aggregation]));
  const achieved = new Map<string, Prisma.Decimal>(kpis.map((kpi) => [kpi.id, new Prisma.Decimal(0)]));
  const latest = new Map<string, Baseline>();
  const activityStates = new Map<string, ActivityState>();

  for (const submission of submissions) {
    for (const { kpiId, siteId, value } of submission.kpiValues) {
      const rule = aggregation.get(kpiId);
      if (rule === "INCREMENTAL") {
        achieved.set(kpiId, (achieved.get(kpiId) ?? new Prisma.Decimal(0)).add(value));
      } else if (rule === "CUMULATIVE") {
        const key = `${kpiId}|${siteId ?? ""}`;
        if (!latest.has(key)) latest.set(key, { kpiId, siteId, value: value.toString() });
      }
    }
    for (const { activityId, state } of submission.activityStates) {
      if (!activityStates.has(activityId)) activityStates.set(activityId, state);
    }
  }
  for (const row of latest.values()) {
    achieved.set(row.kpiId, (achieved.get(row.kpiId) ?? new Prisma.Decimal(0)).add(row.value));
  }
  return { achieved, baselines: [...latest.values()], activityStates };
}

/** Approved progress for one project, optionally as of a date. */
export async function loadApprovedProgress(projectId: string, until?: Date): Promise<ApprovedProgress> {
  const [submissions, kpis] = await Promise.all([
    countableSubmissions(projectId, until),
    prisma.kpi.findMany({ where: { projectId }, select: { id: true, aggregation: true } }),
  ]);
  return summarizeApproved(submissions, kpis);
}

/** A milestone is done when it has activities and the latest approved state of each is Completed. */
export function isMilestoneDone(activityIds: readonly string[], states: ReadonlyMap<string, string>): boolean {
  return activityIds.length > 0 && activityIds.every((id) => states.get(id) === "COMPLETED");
}
