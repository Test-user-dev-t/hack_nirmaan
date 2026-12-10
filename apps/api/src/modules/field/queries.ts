import type { PageRequest } from "@/lib/pagination";
import type { ActivityState, Prisma } from "@prisma/client";
import {
  fieldOutcomeFor,
  parseDateOnly,
  periodLabel,
  reportableMonths,
  toDateOnly,
  type FieldActivity,
  type FieldToday,
  type FieldUpdate,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertFieldScope, type AuthenticatedUser, type FieldScope } from "@/lib/permissions";
import { activeExpenseCategoryNames } from "@/modules/catalog/service";
import { decodeExpense } from "@/modules/money/encoding";
import { countableSubmissions, summarizeApproved } from "@/modules/progress/approved-data";
import { today } from "@/modules/projects/today";
import { submissionState } from "@/modules/submissions/approved";

/** Activities a coordinator reports on: those at their site, or those they own. */
export function assignedActivitiesWhere(scope: FieldScope): Prisma.ActivityWhereInput {
  return {
    milestone: { projectId: scope.projectId },
    archivedAt: null,
    OR: [{ siteId: scope.siteId }, { ownerId: scope.user.id }],
  };
}

/** The coordinator's own updates for their site only. Nobody else's are ever read here. */
export function ownUpdatesWhere(scope: FieldScope): Prisma.SubmissionWhereInput {
  return { projectId: scope.projectId, siteId: scope.siteId, submittedById: scope.user.id };
}

const updateSelect = {
  id: true,
  periodStart: true,
  periodEnd: true,
  submittedAt: true,
  notes: true,
  supersededBy: { select: { id: true } },
  reviews: {
    orderBy: [{ decidedAt: "desc" as const }, { id: "desc" as const }],
    take: 1,
    select: { decision: true, comment: true },
  },
  checks: {
    orderBy: [{ checkedAt: "desc" as const }, { id: "desc" as const }],
    take: 1,
    select: { decision: true, comment: true },
  },
  kpiValues: { select: { kpiId: true, value: true } },
  activityStates: { select: { activityId: true, state: true, note: true } },
  expenses: { select: { amount: true, description: true } },
} satisfies Prisma.SubmissionSelect;

type UpdateRow = Prisma.SubmissionGetPayload<{ select: typeof updateSelect }>;

function toFieldUpdate(row: UpdateRow): FieldUpdate {
  const periodStart = toDateOnly(row.periodStart);
  return {
    id: row.id,
    periodStart,
    periodEnd: toDateOnly(row.periodEnd),
    periodLabel: periodLabel(periodStart),
    submittedAt: row.submittedAt.toISOString(),
    state: submissionState(row.reviews, row.checks),
    reviewerComment: row.reviews[0]?.comment ?? (row.checks[0]?.decision === "CHANGES_REQUESTED" ? row.checks[0].comment : null),
    notes: row.notes,
    activities: row.activityStates.map((a) => ({ activityId: a.activityId, outcome: fieldOutcomeFor(a.state), note: a.note })),
    values: row.kpiValues.map((v) => ({ kpiId: v.kpiId, value: v.value.toString() })),
    expenses: row.expenses.map((e) => {
      const { category, description } = decodeExpense(e.description);
      return { amount: e.amount.toFixed(2), category, note: description };
    }),
    corrected: row.supersededBy !== null,
  };
}

async function loadOwnUpdates(scope: FieldScope, take: number, skip = 0): Promise<FieldUpdate[]> {
  const rows = await prisma.submission.findMany({
    where: ownUpdatesWhere(scope),
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    skip,
    take,
    select: updateSelect,
  });
  return rows.map(toFieldUpdate);
}

/** Latest word per activity: the coordinator's own newest update first, then verified data. */
function activityOutcomes(
  activities: { id: string; title: string }[],
  own: FieldUpdate[],
  verified: ReadonlyMap<string, ActivityState>
): FieldActivity[] {
  return activities.map((activity) => {
    const mine = own.find((u) => !u.corrected && u.activities.some((a) => a.activityId === activity.id));
    const fromMine = mine?.activities.find((a) => a.activityId === activity.id)?.outcome;
    const fromVerified = verified.get(activity.id);
    return {
      id: activity.id,
      title: activity.title,
      outcome: fromMine ?? (fromVerified ? fieldOutcomeFor(fromVerified) : null),
    };
  });
}

export function endOfFieldWeek(date: string): string {
  const day = parseDateOnly(date);
  day.setUTCDate(day.getUTCDate() + (7 - day.getUTCDay()) % 7);
  return toDateOnly(day);
}

/** Everything the "Today" screen and the report form need, and nothing about the wider project. */
export async function getFieldToday(user: AuthenticatedUser | null | undefined) {
  const scope = await assertFieldScope(user);
  const todayText = toDateOnly(today());
  const [site, project, activities, kpis, approved, own] = await Promise.all([
    prisma.site.findUniqueOrThrow({ where: { id: scope.siteId }, select: { id: true, name: true } }),
    prisma.project.findUniqueOrThrow({ where: { id: scope.projectId }, select: { id: true, name: true } }),
    prisma.activity.findMany({
      where: assignedActivitiesWhere(scope),
      orderBy: [{ milestone: { targetDate: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, title: true, dueDate: true },
    }),
    prisma.kpi.findMany({
      where: { projectId: scope.projectId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, aggregation: true },
    }),
    countableSubmissions(scope.projectId),
    loadOwnUpdates(scope, 20),
  ]);

  // Only this site's own last verified figures; never other sites or project totals.
  const summary = summarizeApproved(approved, kpis);
  const baselines = summary.baselines.filter((row) => row.siteId === scope.siteId);
  const lastApproved = new Map<string, string>();
  for (const submission of approved) {
    for (const row of submission.kpiValues) {
      if (row.siteId === scope.siteId && !lastApproved.has(row.kpiId)) {
        lastApproved.set(row.kpiId, row.value.toString());
      }
    }
  }
  const months = reportableMonths(todayText, 3);
  const latest = months[0];
  const reported = new Set(own.map((u) => u.periodStart));
  const due = latest && !reported.has(latest.start) ? latest : null;

  const activityList = activityOutcomes(activities, own, summary.activityStates);
  const outcomes = new Map(activityList.map((activity) => [activity.id, activity.outcome]));
  const weekEnd = endOfFieldWeek(todayText);
  const dueActivities = activities.flatMap(({ id, title, dueDate }) => {
    if (!dueDate || outcomes.get(id) === "done") return [];
    const dueOn = toDateOnly(dueDate);
    return dueOn <= weekEnd ? [{ id, title, dueOn, overdue: dueOn < todayText }] : [];
  }).sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  const details = {
    site,
    project,
    today: todayText,
    due,
    months,
    activities: activityList,
    kpis: kpis.map((kpi) => ({
      ...kpi,
      lastVerified: lastApproved.get(kpi.id) ?? null,
    })),
    baselines,
    expenseCategories: await activeExpenseCategoryNames(),
    recent: own.slice(0, 5),
  } satisfies FieldToday;
  return { ...details, dueActivities };
}

/** The coordinator's own history, newest first, with the review outcome on each. */
export async function countFieldUpdates(user: AuthenticatedUser | null | undefined): Promise<number> {
  const scope = await assertFieldScope(user);
  return prisma.submission.count({ where: ownUpdatesWhere(scope) });
}

export async function listFieldUpdates(user: AuthenticatedUser | null | undefined, page?: PageRequest): Promise<FieldUpdate[]> {
  const scope = await assertFieldScope(user);
  return loadOwnUpdates(scope, page?.limit ?? 50, page?.offset ?? 0);
}

/** One of the coordinator's own updates, or null. */
export async function findOwnUpdate(user: AuthenticatedUser | null | undefined, submissionId: string): Promise<FieldUpdate | null> {
  const scope = await assertFieldScope(user);
  const row = await prisma.submission.findFirst({ where: { id: submissionId, ...ownUpdatesWhere(scope) }, select: updateSelect });
  return row ? toFieldUpdate(row) : null;
}
