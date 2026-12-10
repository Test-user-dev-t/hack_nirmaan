import type { Prisma } from "@prisma/client";
import { FIELD_SETUP_ROLES, ROLES, idSchema, reportableMonths, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { loadPortfolioProjects, portfolioProjectHealth } from "@/modules/dashboard/service";
import { decodeExpense } from "@/modules/money/encoding";
import { today } from "@/modules/projects/today";
import { isMilestoneDone } from "@/modules/progress/approved-data";
import { latestCheck, latestReview, submissionState } from "@/modules/submissions/approved";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function loadWork(where: Prisma.ProjectWhereInput, asOf: Date) {
  return prisma.project.findMany({
    where,
    orderBy: { code: "asc" },
    select: {
      id: true, code: true, name: true,
      milestones: {
        orderBy: [{ targetDate: "asc" }, { id: "asc" }],
        select: {
          id: true, title: true, targetDate: true,
          activities: {
            where: { archivedAt: null },
            select: { id: true, title: true, dueDate: true, site: { select: { name: true } } },
          },
        },
      },
      comments: {
        where: { isBlocker: true, resolvedAt: null },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, body: true, createdAt: true, site: { select: { name: true } }, author: { select: { name: true, role: true } } },
      },
      sites: {
        where: { archivedAt: null },
        orderBy: { name: "asc" },
        select: {
          id: true, name: true,
          _count: { select: { members: { where: { role: "FIELD", user: { role: "field", disabledAt: null } } } } },
        },
      },
      expenses: {
        where: {
          supersededBy: null,
          amount: { gt: 0 },
          checks: { some: { decision: "QUERIED" } },
        },
        orderBy: [{ spentOn: "asc" }, { id: "asc" }],
        select: {
          id: true, description: true, spentOn: true,
          checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true, note: true } },
        },
      },
      submissions: {
        where: { OR: [
          { supersededBy: null },
          { submittedAt: { gte: new Date(asOf.getTime() - WEEK_MS) } },
          { reviews: { some: { decision: "APPROVED", decidedAt: { gte: new Date(asOf.getTime() - WEEK_MS) } } } },
        ] },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        select: {
          id: true, siteId: true, submittedAt: true, periodStart: true, periodEnd: true, supersededBy: { select: { id: true } },
          submittedBy: { select: { role: true } }, site: { select: { name: true } },
          reviews: latestReview, checks: latestCheck,
        },
      },
    },
  });
}

type WorkProject = Awaited<ReturnType<typeof loadWork>>[number];
type PortfolioProject = Awaited<ReturnType<typeof loadPortfolioProjects>>[number];

export function projectWork(project: WorkProject, portfolio: PortfolioProject, asOf: Date) {
  const { health, progress } = portfolioProjectHealth(portfolio, asOf);
  const milestones = project.milestones.map((milestone) => ({
    id: milestone.id,
    title: milestone.title,
    due: toDateOnly(milestone.targetDate),
    done: isMilestoneDone(milestone.activities.map(({ id }) => id), progress.activityStates),
  }));
  const date = toDateOnly(asOf);
  const month = reportableMonths(date, 1)[0];
  if (!month) throw new Error("No reporting month.");
  const reported = new Set(project.submissions
    .filter((row) => !row.supersededBy && toDateOnly(row.periodStart) === month.start)
    .map((row) => row.siteId));
  const overdueMilestones = milestones.filter((row) => !row.done && row.due < date);
  const overdueActivities = project.milestones.flatMap((milestone) => milestone.activities.flatMap((activity) =>
    activity.dueDate && activity.dueDate < asOf && progress.activityStates.get(activity.id) !== "COMPLETED"
      ? [{ id: activity.id, title: activity.title, due: toDateOnly(activity.dueDate), site: activity.site?.name ?? null }]
      : []
  )).sort((a, b) => a.due.localeCompare(b.due));
  const blockers = project.comments.map((row) => ({
    id: row.id, body: row.body, raisedAt: row.createdAt.toISOString(), site: row.site?.name ?? null,
    author: row.author.name, fromField: row.author.role === "field",
  }));
  const queriedExpenses = project.expenses.flatMap((row) =>
    row.checks[0]?.decision === "QUERIED"
      ? [{ id: row.id, title: decodeExpense(row.description).description, date: toDateOnly(row.spentOn), note: row.checks[0].note }]
      : []
  );
  const submissions = project.submissions.map((row) => ({
    id: row.id, submittedAt: row.submittedAt.toISOString(), periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd), site: row.site?.name ?? null, state: submissionState(row.reviews, row.checks),
    replaced: Boolean(row.supersededBy),
    firstCheck: row.submittedBy.role === "field" && row.checks.length === 0 && row.reviews.length === 0,
    approvedAt: row.reviews[0]?.decision === "APPROVED" ? row.reviews[0].decidedAt.toISOString() : null,
  }));
  const current = submissions.filter((row) => !row.replaced);
  const cutoff = new Date(asOf.getTime() - WEEK_MS).toISOString();
  const mostRecentChange = (row: typeof submissions[number]) =>
    row.approvedAt && row.approvedAt > row.submittedAt ? row.approvedAt : row.submittedAt;
  const recentUpdates = submissions.filter((row) => mostRecentChange(row) >= cutoff)
    .sort((a, b) => mostRecentChange(b).localeCompare(mostRecentChange(a)));
  return {
    projectId: project.id, projectCode: project.code, projectName: project.name,
    health: health.status, healthReason: health.reasons[0] ?? null,
    nextMilestone: milestones.find((row) => !row.done && row.due >= date) ?? null,
    completedMilestones: milestones.filter((row) => row.done).map((row) => row.id),
    overdueMilestones, overdueActivities, blockers, queriedExpenses,
    unassignedSites: project.sites.filter((site) => site._count.members === 0).map(({ id, name }) => ({ id, name })),
    missingSites: project.sites.filter((site) => !reported.has(site.id)).map(({ id, name }) => ({ id, name })),
    firstChecks: current.filter((row) => row.firstCheck).length,
    finalReviews: current.filter((row) => row.state === "submitted" && !row.firstCheck).length,
    corrections: current.filter((row) => row.state === "changes_requested"),
    recentUpdates,
  };
}

async function workFor(where: Prisma.ProjectWhereInput, asOf = today()) {
  const [projects, portfolio] = await Promise.all([loadWork(where, asOf), loadPortfolioProjects(where, asOf)]);
  const byId = new Map(portfolio.map((row) => [row.id, row]));
  return projects.flatMap((project) => {
    const figures = byId.get(project.id);
    return figures ? [projectWork(project, figures, asOf)] : [];
  });
}

export async function listOperationsWork(user: AuthenticatedUser | null | undefined) {
  assertHasRole(user, FIELD_SETUP_ROLES);
  const asOf = today();
  const month = reportableMonths(toDateOnly(asOf), 1)[0];
  if (!month) throw new Error("No reporting month.");
  const rows = await workFor({ ...staffProjectFilter(user), status: { not: "COMPLETED" } }, asOf);
  const projects = rows.map(({ projectId, projectCode, projectName, blockers, overdueMilestones, overdueActivities,
    unassignedSites, queriedExpenses, corrections, missingSites }) => ({
    projectId, projectCode, projectName, blockers, overdueMilestones, overdueActivities,
    unassignedSites, queriedExpenses, corrections, missingSites,
  }));
  return { projects, month: { start: month.start, end: month.end } };
}

export async function getProjectWork(user: AuthenticatedUser | null | undefined, projectId: string) {
  await assertProjectAccess(user, projectId, ROLES);
  const [work] = await workFor({ id: idSchema.parse(projectId) });
  return work ?? null;
}
