import type { Prisma } from "@prisma/client";
import { toDateOnly, type AuthenticatedUser } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { pageOf, type PageRequest } from "@/lib/pagination";
import { staffProjectFilter } from "@/lib/permissions";
import { currentExpenses } from "@/modules/money/balances";
import { budgetMilestoneOrder, budgetMilestoneSelect, buildProjectBudget } from "@/modules/money/budget";
import { countedProjectExpenses } from "@/modules/money/service";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "@/modules/reports/dues";

const DAYS_90_MS = 90 * 24 * 60 * 60 * 1000;

const financialSelect = {
  id: true,
  code: true,
  name: true,
  milestones: { orderBy: budgetMilestoneOrder, select: budgetMilestoneSelect },
  expenses: {
    orderBy: [{ spentOn: "desc" }, { id: "desc" }],
    select: {
      id: true, amount: true, activityId: true, milestoneId: true, documentBlobKey: true, spentOn: true,
      supersedesId: true, submissionId: true,
      checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true } },
    },
  },
} satisfies Prisma.ProjectSelect;

type VisibleProject = Prisma.ProjectGetPayload<{ select: typeof financialSelect }>;

interface FlagContext {
  projectId: string;
  projectCode: string;
  projectName: string;
}

type Flag = FlagContext & (
  | { type: "LINE_ITEM_BUDGET"; severity: "WARNING" | "OVER"; activityId: string; title: string; plannedAmount: string | null; actualAmount: string }
  | { type: "SPEND_WITHOUT_EVIDENCE"; severity: "WARNING"; expenseId: string; amount: string; spentOn: string }
  | { type: "EXPENSE_QUERIED" | "EXPENSE_REJECTED"; severity: "WARNING"; expenseId: string; amount: string; spentOn: string }
  | { type: "REPEATED_CHANGE_REQUESTS"; severity: "WARNING"; count: number; windowDays: 90 }
  | { type: "OVERDUE_REPORT"; severity: "WARNING"; reportDueId: string; title: string; dueOn: string }
);

async function financialFlags(project: VisibleProject, context: FlagContext): Promise<Flag[]> {
  const flags: Flag[] = [];
  const counted = await countedProjectExpenses(project.id, project.expenses);
  const budget = buildProjectBudget(project.milestones, counted);
  for (const { lineItems } of budget.milestones) {
    for (const item of lineItems) {
      const { activityId, title, plannedAmount, actualAmount, state } = item;
      if (state !== "OK") {
        flags.push({ ...context, type: "LINE_ITEM_BUDGET", severity: state, activityId, title, plannedAmount, actualAmount });
      }
    }
  }
  for (const expense of counted) {
    if (expense.amount.gt(0) && !expense.documentBlobKey) {
      flags.push({
        ...context, type: "SPEND_WITHOUT_EVIDENCE", severity: "WARNING",
        expenseId: expense.id, amount: expense.amount.toFixed(2), spentOn: toDateOnly(expense.spentOn),
      });
    }
  }
  for (const expense of currentExpenses(project.expenses)) {
    const decision: string | undefined = expense.checks[0]?.decision;
    if (expense.amount.gt(0) && (decision === "QUERIED" || decision === "REJECTED")) {
      flags.push({
        ...context, type: decision === "QUERIED" ? "EXPENSE_QUERIED" : "EXPENSE_REJECTED", severity: "WARNING",
        expenseId: expense.id, amount: expense.amount.toFixed(2), spentOn: toDateOnly(expense.spentOn),
      });
    }
  }
  return flags;
}

async function overdueReportFlags(projectIds: string[], asOf: Date, contexts: Map<string, FlagContext>): Promise<Flag[]> {
  const [dues, sent] = await Promise.all([
    prisma.reportDue.findMany({
      where: { projectId: { in: projectIds }, dueOn: { lt: asOf }, cancelledAt: null },
      orderBy: [{ dueOn: "asc" }, { id: "asc" }],
      include: { reportKind: { select: { key: true, label: true } } },
    }),
    prisma.reportSnapshot.findMany({
      where: { projectId: { in: projectIds }, status: "SENT" },
      select: { projectId: true, periodStart: true, periodEnd: true },
    }),
  ]);
  const sentByProject = Map.groupBy(sent, (snapshot) => snapshot.projectId);
  const unsent = dues.filter((due) => !sentByProject.get(due.projectId)?.some(
    (snapshot) => snapshot.periodStart <= due.periodStart && snapshot.periodEnd >= due.periodEnd,
  ));
  return (await toReportDueRows(unsent, asOf)).flatMap((due): Flag[] => {
    const context = contexts.get(due.projectId);
    return context && due.status === "overdue"
      ? [{ ...context, type: "OVERDUE_REPORT", severity: "WARNING", reportDueId: due.id, title: due.kindLabel, dueOn: due.dueOn }]
      : [];
  });
}

export async function listOversightFlags(user: AuthenticatedUser, page: PageRequest, projectId?: string) {
  const now = new Date();
  const asOf = today(now);
  const projects = await prisma.project.findMany({
    where: { ...staffProjectFilter(user), ...(projectId ? { id: projectId } : {}) },
    orderBy: [{ code: "asc" }, { id: "asc" }],
    select: financialSelect,
  });
  const contexts = new Map(projects.map((project) => [project.id, {
    projectId: project.id, projectCode: project.code, projectName: project.name,
  }]));
  const projectIds = [...contexts.keys()];
  const flags: Flag[] = [];
  if (projectIds.length) {
    const [money, counts, reports] = await Promise.all([
      Promise.all(projects.map((project) => financialFlags(project, {
        projectId: project.id, projectCode: project.code, projectName: project.name,
      }))),
      prisma.changeRequest.groupBy({
        by: ["projectId"],
        where: { projectId: { in: projectIds }, createdAt: { gte: new Date(now.getTime() - DAYS_90_MS), lte: now } },
        _count: { _all: true },
        orderBy: { projectId: "asc" },
      }),
      overdueReportFlags(projectIds, asOf, contexts),
    ]);
    for (const projectFlags of money) flags.push(...projectFlags);
    for (const row of counts) {
      const context = contexts.get(row.projectId);
      if (context && row._count._all >= 3) {
        flags.push({ ...context, type: "REPEATED_CHANGE_REQUESTS", severity: "WARNING", count: row._count._all, windowDays: 90 });
      }
    }
    flags.push(...reports);
  }
  const { items, page: info } = pageOf(flags, page);
  return { today: toDateOnly(asOf), flags: items, page: info };
}
