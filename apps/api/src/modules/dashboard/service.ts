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
import { assertHasRole, assertProjectAccess, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { isMilestoneDone, loadApprovedProgress } from "@/modules/progress/approved-data";
import { today as currentDate } from "@/modules/projects/today";
import { computeProjectHealth } from "./health";

const DAY_MS = 24 * 60 * 60 * 1000;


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

type KpiFigures = Awaited<ReturnType<typeof kpiFigures>>;

function toKpiProgress({ kpis, progress }: KpiFigures): KpiProgress[] {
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

/** Achieved against the current target for each KPI of one project. */
export async function getKpiProgress(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  today: Date = currentDate()
): Promise<KpiProgress[]> {
  await assertProjectAccess(user, projectId, ROLES);
  return toKpiProgress(await kpiFigures(projectId, today));
}

const HEALTH_CONCURRENCY = 8;

const healthSelect = {
  id: true,
  code: true,
  name: true,
  startDate: true,
  programTemplate: { select: { name: true } },
  members: {
    where: { role: { in: ["PARTNERSHIP_MANAGER", "OPS_MANAGER"] } },
    orderBy: { createdAt: "asc" },
    select: { user: { select: { name: true } } },
  },
  funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
  milestones: { select: { title: true, targetDate: true, activities: { where: { archivedAt: null }, select: { id: true } } } },
  submissions: { orderBy: { submittedAt: "desc" }, take: 1, select: { submittedAt: true } },
} satisfies Prisma.ProjectSelect;

type HealthProject = Prisma.ProjectGetPayload<{ select: typeof healthSelect }>;

interface ProjectHealthFigures {
  row: ProjectHealthRow;
  stale: boolean;
  overdueMilestones: number;
  dueSoon: number;
}

/** Health for one project: its KPIs against plan, open milestones and how recent its last update is. */
async function projectHealth(project: HealthProject, today: Date): Promise<ProjectHealthFigures> {
  const in30Days = today.getTime() + 30 * DAY_MS;
  const figures = await kpiFigures(project.id, today);
  const { kpis, progress } = figures;
  const milestones = project.milestones.map((m) => ({
    title: m.title,
    targetDate: m.targetDate,
    done: isMilestoneDone(m.activities.map((a) => a.id), progress.activityStates),
  }));
  let overdueMilestones = 0;
  let dueSoon = 0;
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
  return {
    row: {
      id: project.id,
      code: project.code,
      name: project.name,
      partners: [...new Set(project.funding.map((f) => f.grant.partner.name))],
      program: project.programTemplate?.name ?? null,
      managers: [...new Set(project.members.map((m) => m.user.name))],
      kpis: toKpiProgress(figures),
      status: health.status,
      reasons: health.reasons,
      latestSubmissionAt: latest?.toISOString() ?? null,
    },
    stale: health.stale,
    overdueMilestones,
    dueSoon,
  };
}

/** Run `work` over `items` with at most `limit` in flight, keeping the input order. */
async function mapConcurrent<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index] as T);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Health for a single project, without working out the whole portfolio. */
export async function getProjectHealth(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  today: Date = currentDate()
): Promise<{ health: ProjectHealthRow; today: string }> {
  await assertProjectAccess(user, projectId, ROLES);
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: healthSelect });
  return { health: (await projectHealth(project, today)).row, today: toDateOnly(today) };
}

/** Counts, project health and what needs attention, for the projects the user can see. */
export async function getDashboardSummary(
  user: AuthenticatedUser | null | undefined,
  today: Date = currentDate()
): Promise<DashboardSummary> {
  assertHasRole(user, ROLES);
  const projects = await prisma.project.findMany({
    where: staffProjectFilter(user),
    orderBy: { code: "asc" },
    select: healthSelect,
  });

  // Projects are independent, so work them out a few at a time instead of one after another.
  const figures = await mapConcurrent(projects, HEALTH_CONCURRENCY, (project) => projectHealth(project, today));
  const rows = figures.map((f) => f.row);
  const dueSoon = figures.reduce((sum, f) => sum + f.dueSoon, 0);
  const overdueMilestones = figures.reduce((sum, f) => sum + f.overdueMilestones, 0);
  const staleProjects = figures.filter((f) => f.stale).length;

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
