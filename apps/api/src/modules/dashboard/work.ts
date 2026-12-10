import type { Prisma } from "@prisma/client";
import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  FIELD_SETUP_ROLES,
  REPORT_ROLES,
  REVIEWER_ROLES,
  ROLES,
  SUBMITTER_ROLES,
  hasRole,
  toDateOnly,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { decodeExpense } from "@/modules/money/encoding";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "@/modules/reports/dues";
import { countCheckQueue, listCheckQueue } from "@/modules/reviews/checks";
import { countReviewQueue, listReviewQueue } from "@/modules/reviews/service";
import { latestReview } from "@/modules/submissions/approved";
import { approvedPortfolioSubmissions } from "./service";
import { STALE_AFTER_DAYS } from "./health";

const PREVIEW = { limit: 2, offset: 0, q: undefined };
const DAY_MS = 86_400_000;

async function billsToCheck(user: AuthenticatedUser): Promise<Prisma.ExpenseEntryWhereInput> {
  const project = staffProjectFilter(user);
  const unchecked = {
    recordedById: { not: user.id },
    supersededBy: null,
    amount: { not: 0 },
    checks: { none: {} },
  } satisfies Prisma.ExpenseEntryWhereInput;

  // Read the approval and correction history only for accessible projects with field bills to check.
  const projects = await prisma.project.findMany({
    where: { ...project, expenses: { some: { ...unchecked, submissionId: { not: null } } } },
    select: { submissions: { select: { id: true, supersedesId: true, reviews: latestReview } } },
  });
  const approvedIds = projects.flatMap(({ submissions }) =>
    approvedPortfolioSubmissions(submissions).map(({ id }) => id)
  );
  return {
    ...unchecked,
    project,
    OR: [{ submissionId: null }, { submissionId: { in: approvedIds } }],
  };
}

async function workCounts(user: AuthenticatedUser, bills: Prisma.ExpenseEntryWhereInput | null) {
  const [reviews, checks, expenses] = await Promise.all([
    hasRole(user, REVIEWER_ROLES) ? countReviewQueue(user) : null,
    hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]) ? countCheckQueue(user) : null,
    bills ? prisma.expenseEntry.count({ where: bills }) : null,
  ]);
  return { reviews, checks, expenses };
}

async function expensePreview(where: Prisma.ExpenseEntryWhereInput) {
  const expenses = await prisma.expenseEntry.findMany({
    where,
    take: PREVIEW.limit,
    orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true, projectId: true, description: true, amount: true, spentOn: true, documentBlobKey: true,
      recordedBy: { select: { name: true } },
      project: {
        select: {
          name: true,
          funding: {
            take: 1,
            orderBy: [{ createdAt: "asc" }, { grantId: "asc" }],
            select: { grant: { select: { currency: true } } },
          },
        },
      },
    },
  });
  return expenses.map((expense) => ({
    id: expense.id,
    projectId: expense.projectId,
    projectName: expense.project.name,
    ...decodeExpense(expense.description),
    amount: expense.amount.toFixed(2),
    currency: expense.project.funding[0]?.grant.currency ?? "INR",
    spentOn: toDateOnly(expense.spentOn),
    recordedByName: expense.recordedBy.name,
    hasBill: Boolean(expense.documentBlobKey),
  }));
}

async function overdueReports(project: Prisma.ProjectWhereInput, asOf: Date) {
  const dues = await prisma.reportDue.findMany({
    where: { project, cancelledAt: null, dueOn: { lt: asOf } },
    orderBy: [{ dueOn: "asc" }, { id: "asc" }],
    include: { reportKind: { select: { key: true, label: true } }, project: { select: { name: true } } },
  });
  const rows = await toReportDueRows(dues, asOf);
  const names = new Map(dues.map((due) => [due.projectId, due.project.name]));
  return rows.filter((row) => row.status === "overdue").map(({ id, projectId, kindLabel, dueOn }) => ({
    id, projectId, projectName: names.get(projectId) ?? "", kindLabel, dueOn,
  }));
}

async function unassignedSites(project: Prisma.ProjectWhereInput) {
  const where = {
    archivedAt: null,
    project: { ...project, status: "ACTIVE" },
    members: { none: { role: "FIELD", user: { role: "field", disabledAt: null } } },
  } satisfies Prisma.SiteWhereInput;
  const [count, sites] = await Promise.all([
    prisma.site.count({ where }),
    prisma.site.findMany({
      where,
      orderBy: [{ project: { code: "asc" } }, { name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, projectId: true, project: { select: { name: true } } },
      take: PREVIEW.limit,
    }),
  ]);
  return {
    count,
    sites: sites.map(({ id, name, projectId, project: row }) => ({
      id, name, projectId, projectName: row.name,
    })),
  };
}

function staleProjects(project: Prisma.ProjectWhereInput, asOf: Date) {
  // The 14th day is stale for a project that has never sent an update.
  const cutoff = new Date(asOf.getTime() - STALE_AFTER_DAYS * DAY_MS);
  return prisma.project.findMany({
    where: {
      ...project,
      status: "ACTIVE",
      startDate: { lte: cutoff },
      submissions: { none: { submittedAt: { gte: new Date(cutoff.getTime() + DAY_MS) } } },
    },
    orderBy: [{ code: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
    take: PREVIEW.limit,
  });
}

/** Personal work previews in existing project scope. A null count means the queue is unavailable to the role. */
export async function getDashboardWork(
  user: AuthenticatedUser | null | undefined,
  countsOnly: boolean,
  asOf: Date = today(),
) {
  assertHasRole(user, ROLES);
  const bills = hasRole(user, EXPENSE_CHECK_ROLES) ? await billsToCheck(user) : null;
  if (countsOnly) return { counts: await workCounts(user, bills) };

  const project = staffProjectFilter(user);
  const [counts, reviews, checks, expenses, reports, assignments, updates] = await Promise.all([
    workCounts(user, bills),
    hasRole(user, REVIEWER_ROLES) ? listReviewQueue(user, PREVIEW) : [],
    hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]) ? listCheckQueue(user, PREVIEW) : [],
    bills ? expensePreview(bills) : [],
    hasRole(user, REPORT_ROLES) ? overdueReports(project, asOf) : [],
    hasRole(user, FIELD_SETUP_ROLES) ? unassignedSites(project) : { count: 0, sites: [] },
    hasRole(user, SUBMITTER_ROLES) ? staleProjects(project, asOf) : [],
  ]);

  return {
    counts,
    totals: { reports: reports.length, sites: assignments.count },
    reviews,
    checks,
    expenses,
    reports: reports.slice(0, PREVIEW.limit),
    sites: assignments.sites,
    updates,
  };
}
