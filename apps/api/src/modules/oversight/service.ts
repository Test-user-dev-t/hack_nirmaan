import { ADMIN_ROLES, type LineItemBudgetDto } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { loadBudgetExpenses, loadBudgetMilestones, summarizeBudget } from "@/modules/money/budget";
import { toReportDueRows } from "@/modules/reports/dues";
import { today } from "@/modules/projects/today";

type OversightFlag = { projectId: string } & (
  | { kind: "BUDGET_WARNING" | "BUDGET_OVERRUN"; lineItem: LineItemBudgetDto }
  | { kind: "SPEND_WITHOUT_EVIDENCE" | "QUERIED_EXPENSE"; expenseId: string; activityId: string | null; amount: string }
  | { kind: "REPEATED_CHANGE_REQUESTS"; count: number }
  | { kind: "OVERDUE_REPORT"; reportDueId: string; dueOn: string }
);

export async function listOversightFlags(user: AuthenticatedUser, now = new Date()): Promise<OversightFlag[]> {
  assertHasRole(user, ADMIN_ROLES);
  const asOf = today(now);
  const since = new Date(now.getTime() - 90 * 86_400_000);
  const [milestones, expenses, requests, dues] = await Promise.all([
    loadBudgetMilestones(),
    loadBudgetExpenses(),
    prisma.changeRequest.groupBy({
      by: ["projectId"],
      where: { createdAt: { gte: since, lte: now } },
      _count: { _all: true },
      orderBy: { projectId: "asc" },
    }),
    prisma.reportDue.findMany({
      where: { dueOn: { lt: asOf }, cancelledAt: null },
      orderBy: [{ dueOn: "asc" }, { id: "asc" }],
      include: { reportKind: { select: { key: true, label: true } } },
    }),
  ]);
  const flags: OversightFlag[] = [];
  const projectByMilestone = new Map(milestones.map((milestone) => [milestone.id, milestone.projectId]));
  for (const milestone of summarizeBudget(milestones, expenses)) {
    const projectId = projectByMilestone.get(milestone.milestoneId)!;
    for (const lineItem of milestone.lineItems) {
      if (lineItem.status === "WARNING" || lineItem.status === "OVERRUN") {
        flags.push({
          projectId,
          kind: lineItem.status === "OVERRUN" ? "BUDGET_OVERRUN" : "BUDGET_WARNING",
          lineItem,
        });
      }
    }
  }
  for (const row of expenses) {
    if (!row.amount.gt(0)) continue;
    const detail = { projectId: row.projectId, expenseId: row.id, activityId: row.activityId, amount: row.amount.toFixed(2) };
    if (!row.documentBlobKey && !row.submission?._count.evidence) {
      flags.push({ ...detail, kind: "SPEND_WITHOUT_EVIDENCE" });
    }
    if (row.checks[0]?.decision === "QUERIED") flags.push({ ...detail, kind: "QUERIED_EXPENSE" });
  }
  for (const row of requests) {
    if (row._count._all >= 3) flags.push({ projectId: row.projectId, kind: "REPEATED_CHANGE_REQUESTS", count: row._count._all });
  }
  for (const due of await toReportDueRows(dues, asOf)) {
    if (due.status === "overdue") {
      flags.push({ projectId: due.projectId, kind: "OVERDUE_REPORT", reportDueId: due.id, dueOn: due.dueOn });
    }
  }
  return flags;
}
