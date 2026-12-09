import { prisma } from "@/lib/db";
import { loadApprovedProgress } from "@/modules/progress/approved-data";

/** What can be reported on in a project, and the approved values to compare against. */
export async function loadReportingContext(projectId: string) {
  const [kpis, sites, activities, progress] = await Promise.all([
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
    loadApprovedProgress(projectId),
  ]);
  return { kpis, sites, activities, baselines: progress.baselines };
}

export type ReportingContext = Awaited<ReturnType<typeof loadReportingContext>>;
