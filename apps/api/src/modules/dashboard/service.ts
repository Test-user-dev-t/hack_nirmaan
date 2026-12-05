import { Prisma } from "@prisma/client";
import {
  PROJECT_HEALTH,
  ROLES,
  toDateOnly,
  type DashboardSummary,
  type KpiProgress,
  type ProjectHealthRow,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { loadApprovedProgress } from "@/modules/progress/approved-data";
import { today as currentDate } from "@/modules/projects/today";
import { computeProjectHealth } from "./health";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A milestone is done when it has activities and the latest approved status of each is Completed. */
function isDone(activityIds: string[], states: Map<string, string>): boolean {
  return activityIds.length > 0 && activityIds.every((id) => states.get(id) === "COMPLETED");
}

async function kpiFigures(projectId: string, today: Date) {
  const [kpis, progress] = await Promise.all([
    prisma.kpi.findMany({
      where: { projectId },
      orderBy: { name: "asc" },
      include: {
        commitments: { orderBy: { version: "desc" }, take: 1 },
        planned: { where: { periodStart: { lte: today } }, orderBy: { periodStart: "desc" }, take: 1 },
      },
    }),
    loadApprovedProgress(projectId),
  ]);
  return { kpis, progress };
}

function percent(achieved: Prisma.Decimal, target: Prisma.Decimal | undefined): number | null {
  if (!target || target.isZero()) return null;
  return achieved.div(target).mul(100).toDecimalPlaces(1).toNumber();
}

/** Achieved against the current target for each KPI of one project. */
export async function getKpiProgress(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  today: Date = currentDate()
): Promise<KpiProgress[]> {
  await assertProjectAccess(user, projectId, ROLES);
  const { kpis, progress } = await kpiFigures(projectId, today);
  return kpis.map((kpi) => {
    const achieved = progress.achieved.get(kpi.id) ?? new Prisma.Decimal(0);
    const target = kpi.commitments[0];
    return {
      kpiId: kpi.id,
      name: kpi.name,
      unit: kpi.unit,
      type: kpi.type,
      aggregation: kpi.aggregation,
      achieved: achieved.toString(),
      target: target?.targetValue.toString() ?? null,
      deadline: target ? toDateOnly(target.deadline) : null,
      planned: kpi.planned[0]?.plannedValue.toString() ?? null,
      percentOfTarget: percent(achieved, target?.targetValue),
    };
  });
}

/** Counts, project health and what needs attention, for the projects the user can see. */
export async function getDashboardSummary(
  user: AuthenticatedUser | null | undefined,
  today: Date = currentDate()
): Promise<DashboardSummary> {
  assertHasRole(user, ROLES);
  const projects = await prisma.project.findMany({
    where: user.role === "admin" ? {} : { members: { some: { userId: user.id } } },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
      milestones: { select: { title: true, targetDate: true, activities: { select: { id: true } } } },
      submissions: { orderBy: { submittedAt: "desc" }, take: 1, select: { submittedAt: true } },
    },
  });

  const in30Days = today.getTime() + 30 * DAY_MS;
  let dueSoon = 0;
  let overdueMilestones = 0;
  const rows: ProjectHealthRow[] = [];
  let staleProjects = 0;

  for (const project of projects) {
    const { kpis, progress } = await kpiFigures(project.id, today);
    const milestones = project.milestones.map((m) => ({
      title: m.title,
      targetDate: m.targetDate,
      done: isDone(m.activities.map((a) => a.id), progress.activityStates),
    }));
    for (const m of milestones.filter((item) => !item.done)) {
      const at = m.targetDate.getTime();
      if (at < today.getTime()) overdueMilestones += 1;
      else if (at <= in30Days) dueSoon += 1;
    }
    const latest = project.submissions[0]?.submittedAt ?? null;
    const health = computeProjectHealth({
      today,
      projectStart: project.startDate,
      milestones,
      latestSubmissionAt: latest,
      kpis: kpis.map((kpi) => ({
        name: kpi.name,
        achieved: (progress.achieved.get(kpi.id) ?? new Prisma.Decimal(0)).toString(),
        planned: kpi.planned[0]?.plannedValue.toString() ?? null,
      })),
    });
    rows.push({
      id: project.id,
      code: project.code,
      name: project.name,
      partners: [...new Set(project.funding.map((f) => f.grant.partner.name))],
      status: health.status,
      reasons: health.reasons,
      latestSubmissionAt: latest?.toISOString() ?? null,
    });
    if (health.stale) staleProjects += 1;
  }

  const severity = (row: ProjectHealthRow) => PROJECT_HEALTH.indexOf(row.status);
  return {
    today: toDateOnly(today),
    counts: {
      projects: rows.length,
      milestonesDueNext30Days: dueSoon,
      overdueMilestones,
      staleProjects,
    },
    projects: rows,
    needsAttention: rows
      .filter((row) => row.status !== "on_track")
      .sort((a, b) => severity(a) - severity(b) || a.code.localeCompare(b.code)),
  };
}
