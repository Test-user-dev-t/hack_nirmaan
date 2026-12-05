import { prisma } from "@/lib/db";
import { latestApprovedBaselines } from "./approved";

/** What can be reported on in a project, and the approved values to compare against. */
export async function loadReportingContext(projectId: string) {
  const [kpis, sites, activities, baselines] = await Promise.all([
    prisma.kpi.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, aggregation: true },
    }),
    prisma.site.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.activity.findMany({
      where: { milestone: { projectId } },
      orderBy: [{ milestone: { targetDate: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
      select: {
        id: true,
        title: true,
        milestone: { select: { title: true } },
        site: { select: { name: true } },
      },
    }),
    latestApprovedBaselines(projectId),
  ]);
  return { kpis, sites, activities, baselines };
}

export type ReportingContext = Awaited<ReturnType<typeof loadReportingContext>>;
