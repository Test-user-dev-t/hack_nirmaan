import { Prisma } from "@prisma/client";
import {
  ROLES,
  toDateOnly,
  type DashboardSummary,
  type ProgrammeHealth,
  type KpiProgress,
  type ProjectHealthRow,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { isMilestoneDone, loadApprovedProgress, summarizeApproved, type ApprovedProgress } from "@/modules/progress/approved-data";
import { latestReview, submissionState } from "@/modules/submissions/approved";
import { today as currentDate } from "@/modules/projects/today";
import { computeProjectHealth, emptyHealthCounts, healthSeverity } from "./health";

const DAY_MS = 24 * 60 * 60 * 1000;


function portfolioKpis(today: Date) {
  return {
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      unit: true,
      type: true,
      aggregation: true,
      commitments: { orderBy: { version: "desc" }, take: 1, select: { targetValue: true, deadline: true } },
      planned: { where: { periodStart: { lte: today } }, orderBy: { periodStart: "desc" }, take: 1, select: { plannedValue: true } },
    },
  } satisfies Prisma.Project$kpisArgs;
}

async function kpiFigures(projectId: string, today: Date) {
  const [kpis, progress] = await Promise.all([
    prisma.kpi.findMany({
      where: { projectId },
      ...portfolioKpis(today),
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

function toKpiProgress(kpis: KpiFigures["kpis"], progress: ApprovedProgress): KpiProgress[] {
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
  const { kpis, progress } = await kpiFigures(projectId, today);
  return toKpiProgress(kpis, progress);
}

/** Bulk inputs shared by the projects list and dashboard. Callers supply their access scope. */
export async function loadPortfolioProjects(where: Prisma.ProjectWhereInput, today: Date) {
  return prisma.project.findMany({
    where,
    orderBy: [{ code: "asc" }, { id: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      startDate: true,
      programTemplate: { select: { id: true, name: true } },
      funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
      milestones: { select: { title: true, targetDate: true, activities: { where: { archivedAt: null }, select: { id: true } } } },
      kpis: portfolioKpis(today),
      submissions: {
        orderBy: [{ periodEnd: "desc" }, { submittedAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          supersedesId: true,
          submittedAt: true,
          reviews: latestReview,
          kpiValues: { select: { kpiId: true, siteId: true, value: true } },
          activityStates: { select: { activityId: true, state: true } },
        },
      },
    },
  });
}

type PortfolioProject = Awaited<ReturnType<typeof loadPortfolioProjects>>[number];

type ReviewedSubmission = Pick<PortfolioProject["submissions"][number], "id" | "supersedesId" | "reviews">;

/** Match countableSubmissions for projects whose submissions are already loaded in bulk. */
export function approvedPortfolioSubmissions<T extends ReviewedSubmission>(submissions: readonly T[]): T[] {
  const approved = submissions.filter((row) => submissionState(row.reviews) === "approved");
  const corrects = new Map(submissions.map((row) => [row.id, row.supersedesId]));
  const replaced = new Set<string>();
  for (const row of approved) {
    for (let id = row.supersedesId; id && !replaced.has(id); id = corrects.get(id) ?? null) {
      replaced.add(id);
    }
  }
  return approved.filter((row) => !replaced.has(row.id));
}

export function portfolioProjectHealth(project: PortfolioProject, today: Date) {
  const progress = summarizeApproved(approvedPortfolioSubmissions(project.submissions), project.kpis);
  const milestones = project.milestones.map((m) => ({
    title: m.title,
    targetDate: m.targetDate,
    done: isMilestoneDone(m.activities.map((a) => a.id), progress.activityStates),
  }));
  // Progress is ordered by reporting period. Freshness uses the actual submission timestamp.
  const latest = project.submissions.reduce<Date | null>(
    (max, { submittedAt }) => (!max || submittedAt > max ? submittedAt : max),
    null
  );
  const health = computeProjectHealth({
    today,
    projectStart: project.startDate,
    milestones,
    latestSubmissionAt: latest,
    kpis: project.kpis.map((kpi) => ({
      name: kpi.name,
      achieved: progress.achieved.get(kpi.id)?.toString() ?? "0",
      planned: kpi.planned[0]?.plannedValue.toString() ?? null,
    })),
  });
  return { health, milestones, latest, progress };
}

/** Counts, project health and what needs attention, for the projects the user can see. */
export async function getDashboardSummary(
  user: AuthenticatedUser | null | undefined,
  today: Date = currentDate()
): Promise<DashboardSummary> {
  assertHasRole(user, ROLES);
  const projects = await loadPortfolioProjects(staffProjectFilter(user), today);

  const in30Days = today.getTime() + 30 * DAY_MS;
  let dueSoon = 0;
  let overdueMilestones = 0;
  const rows: ProjectHealthRow[] = [];
  let staleProjects = 0;
  const programmes = new Map<string | null, ProgrammeHealth>();

  for (const project of projects) {
    const { health, milestones, latest, progress } = portfolioProjectHealth(project, today);
    for (const m of milestones) {
      if (m.done) continue;
      const at = m.targetDate.getTime();
      if (at < today.getTime()) overdueMilestones += 1;
      else if (at <= in30Days) dueSoon += 1;
    }
    rows.push({
      id: project.id,
      code: project.code,
      name: project.name,
      programme: project.programTemplate,
      partners: [...new Set(project.funding.map((f) => f.grant.partner.name))],
      kpis: toKpiProgress(project.kpis, progress),
      status: health.status,
      reasons: health.reasons,
      latestSubmissionAt: latest?.toISOString() ?? null,
    });
    if (health.stale) staleProjects += 1;

    const programId = project.programTemplate?.id ?? null;
    const group = programmes.get(programId) ?? { programme: project.programTemplate, healthCounts: emptyHealthCounts() };
    group.healthCounts[health.status] += 1;
    programmes.set(programId, group);
  }

  return {
    today: toDateOnly(today),
    counts: {
      projects: rows.length,
      milestonesDueNext30Days: dueSoon,
      overdueMilestones,
      staleProjects,
    },
    projects: rows,
    programmeHealth: [...programmes.values()].sort((a, b) => {
      if (!a.programme) return 1;
      if (!b.programme) return -1;
      return a.programme.name.localeCompare(b.programme.name);
    }),
    needsAttention: rows
      .filter((row) => row.status !== "on_track")
      .sort((a, b) => healthSeverity(a.status) - healthSeverity(b.status) || a.code.localeCompare(b.code)),
  };
}
