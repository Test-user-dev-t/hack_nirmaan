import { prisma } from "@/lib/db";
import type { Baseline } from "@nirman/shared";
import { countableSubmissions, summarizeApproved, type CountableSubmission } from "@/modules/progress/approved-data";

/** What can be reported on in a project, and the approved values to compare against. */
export function latestReportedValues(submissions: readonly Pick<CountableSubmission, "kpiValues">[]): Baseline[] {
  const latest = new Map<string, Baseline>();
  for (const submission of submissions) {
    for (const { kpiId, siteId, value } of submission.kpiValues) {
      const key = `${kpiId}|${siteId ?? ""}`;
      if (!latest.has(key)) latest.set(key, { kpiId, siteId, value: value.toString() });
    }
  }
  return [...latest.values()];
}

export async function loadReportingContext(projectId: string) {
  const [kpis, sites, activities, approved] = await Promise.all([
    prisma.kpi.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, aggregation: true },
    }),
    prisma.site.findMany({
      where: { projectId, archivedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.activity.findMany({
      where: { milestone: { projectId }, archivedAt: null },
      orderBy: [{ milestone: { targetDate: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        milestone: { select: { title: true } },
        site: { select: { name: true } },
      },
    }),
    countableSubmissions(projectId),
  ]);
  return { kpis, sites, activities, baselines: summarizeApproved(approved, kpis).baselines, latestApprovedValues: latestReportedValues(approved) };
}

export type ReportingContext = Awaited<ReturnType<typeof loadReportingContext>>;
