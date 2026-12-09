import { Prisma } from "@prisma/client";
import { ROLES, projectBudgetParamsSchema, toDateOnly, type LineItemBudgetDto, type ProjectBudgetDto } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { countedExpenses } from "./service";

const ZERO = new Prisma.Decimal(0);

export function budgetStatus(budget: Prisma.Decimal | null, spent: Prisma.Decimal): LineItemBudgetDto["status"] {
  if (!budget) return "UNBUDGETED";
  if (spent.gt(0) && spent.gte(budget)) return "OVERRUN";
  if (budget.gt(0) && spent.gte(budget.mul("0.80"))) return "WARNING";
  return "ON_TRACK";
}

export function loadBudgetMilestones(projectId?: string) {
  return prisma.milestone.findMany({
    where: { projectId },
    orderBy: [{ targetDate: "asc" }, { id: "asc" }],
    select: {
      id: true, projectId: true, title: true,
      activities: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { id: true, title: true, startDate: true, dueDate: true, budgetAmount: true },
      },
    },
  });
}

export async function loadBudgetExpenses(projectId?: string) {
  const expenses = await prisma.expenseEntry.findMany({
    where: { projectId },
    orderBy: { id: "asc" },
    select: {
      id: true, projectId: true, activityId: true, milestoneId: true,
      amount: true, supersedesId: true, submissionId: true, documentBlobKey: true,
      submission: { select: { _count: { select: { evidence: true } } } },
      checks: {
        orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { decision: true },
      },
    },
  });
  return countedExpenses(expenses);
}

type BudgetMilestone = Awaited<ReturnType<typeof loadBudgetMilestones>>[number];
type BudgetExpense = Awaited<ReturnType<typeof loadBudgetExpenses>>[number];

export function summarizeBudget(
  milestones: readonly BudgetMilestone[],
  expenses: readonly BudgetExpense[]
): ProjectBudgetDto["milestones"] {
  const activityMilestones = new Map<string, string>();
  for (const milestone of milestones) {
    for (const activity of milestone.activities) activityMilestones.set(activity.id, milestone.id);
  }

  const milestoneSpend = new Map<string, Prisma.Decimal>();
  const lineItemSpend = new Map<string, Prisma.Decimal>();
  for (const expense of expenses) {
    const linkedMilestoneId = expense.activityId ? activityMilestones.get(expense.activityId) : undefined;
    const milestoneId = linkedMilestoneId ?? expense.milestoneId;
    if (expense.activityId && linkedMilestoneId) {
      lineItemSpend.set(expense.activityId, (lineItemSpend.get(expense.activityId) ?? ZERO).add(expense.amount));
    }
    if (milestoneId) {
      milestoneSpend.set(milestoneId, (milestoneSpend.get(milestoneId) ?? ZERO).add(expense.amount));
    }
  }

  return milestones.map((milestone) => {
    const planned = milestone.activities.reduce<Prisma.Decimal | null>((total, activity) =>
      activity.budgetAmount === null ? total : (total ?? ZERO).add(activity.budgetAmount), null);
    const lineItems = milestone.activities.map((activity): LineItemBudgetDto => {
      const spent = lineItemSpend.get(activity.id) ?? ZERO;
      return {
        activityId: activity.id,
        milestoneId: milestone.id,
        title: activity.title,
        startDate: activity.startDate ? toDateOnly(activity.startDate) : null,
        dueDate: activity.dueDate ? toDateOnly(activity.dueDate) : null,
        budgetAmount: activity.budgetAmount?.toFixed(2) ?? null,
        spentAmount: spent.toFixed(2),
        status: budgetStatus(activity.budgetAmount, spent),
      };
    });
    return {
      milestoneId: milestone.id,
      title: milestone.title,
      budgetAmount: planned?.toFixed(2) ?? null,
      spentAmount: (milestoneSpend.get(milestone.id) ?? ZERO).toFixed(2),
      lineItems,
    };
  });
}

export async function getProjectBudget(user: AuthenticatedUser, projectId: string): Promise<ProjectBudgetDto> {
  await assertProjectAccess(user, projectId, ROLES);
  const { id } = projectBudgetParamsSchema.parse({ id: projectId });
  const project = await prisma.project.findUnique({ where: { id }, select: { id: true } });
  if (!project) throw new ApiError(404, "not_found", "Project not found.");
  const [milestones, expenses] = await Promise.all([loadBudgetMilestones(id), loadBudgetExpenses(id)]);
  return { projectId: id, currency: "INR", milestones: summarizeBudget(milestones, expenses) };
}
