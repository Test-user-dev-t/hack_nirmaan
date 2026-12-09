import { Prisma } from "@prisma/client";
import type { LineItemBudgetDto } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { countedProjectExpenses } from "./service";

const ZERO = new Prisma.Decimal(0);
type BudgetState = "OK" | "WARNING" | "OVER";
type LineItem = LineItemBudgetDto["milestones"][number]["lineItems"][number] & { state: BudgetState };
type MilestoneBudget = Omit<LineItemBudgetDto["milestones"][number], "lineItems"> & {
  state: BudgetState;
  lineItems: LineItem[];
};

export const budgetMilestoneSelect = {
  id: true,
  title: true,
  activities: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true, title: true, budgetAmount: true },
  },
} satisfies Prisma.MilestoneSelect;

export const budgetMilestoneOrder = [{ sortOrder: "asc" }, { id: "asc" }] satisfies Prisma.MilestoneOrderByWithRelationInput[];

type BudgetMilestone = Prisma.MilestoneGetPayload<{ select: typeof budgetMilestoneSelect }>;
type Spend = { amount: Prisma.Decimal; activityId: string | null; milestoneId: string | null };

function budgetState(planned: Prisma.Decimal | null, actual: Prisma.Decimal): BudgetState {
  if (!planned || actual.lte(0)) return "OK";
  if (actual.gte(planned)) return "OVER";
  if (actual.gte(planned.mul("0.8"))) return "WARNING";
  return "OK";
}

const lineItemStatus = { OK: "ON_TRACK", WARNING: "WARNING", OVER: "OVERRUN" } as const;

function toLineItem(activity: BudgetMilestone["activities"][number], actual: Prisma.Decimal): LineItem {
  const state = budgetState(activity.budgetAmount, actual);
  return {
    activityId: activity.id,
    title: activity.title,
    plannedAmount: activity.budgetAmount?.toFixed(2) ?? null,
    actualAmount: actual.toFixed(2),
    status: activity.budgetAmount ? lineItemStatus[state] : "UNBUDGETED",
    state,
  };
}

/** The activity determines the milestone when present. Milestone-only spend counts once. */
export function buildProjectBudget(milestones: BudgetMilestone[], expenses: readonly Spend[]) {
  const activityMilestones = new Map<string, string>();
  for (const milestone of milestones) {
    for (const activity of milestone.activities) activityMilestones.set(activity.id, milestone.id);
  }

  const activitySpend = new Map<string, Prisma.Decimal>();
  const milestoneSpend = new Map<string, Prisma.Decimal>();
  let unassignedActual = ZERO;
  for (const expense of expenses) {
    const activityMilestone = expense.activityId ? activityMilestones.get(expense.activityId) : undefined;
    if (expense.activityId && activityMilestone) {
      activitySpend.set(expense.activityId, (activitySpend.get(expense.activityId) ?? ZERO).add(expense.amount));
    }
    const milestoneId = activityMilestone ?? expense.milestoneId;
    if (milestoneId) {
      milestoneSpend.set(milestoneId, (milestoneSpend.get(milestoneId) ?? ZERO).add(expense.amount));
    } else {
      unassignedActual = unassignedActual.add(expense.amount);
    }
  }

  const rows: MilestoneBudget[] = milestones.map((milestone) => {
    let planned: Prisma.Decimal | null = null;
    const lineItems: LineItem[] = [];
    for (const activity of milestone.activities) {
      if (activity.budgetAmount) planned = (planned ?? ZERO).add(activity.budgetAmount);
      lineItems.push(toLineItem(activity, activitySpend.get(activity.id) ?? ZERO));
    }
    const actual = milestoneSpend.get(milestone.id) ?? ZERO;
    return {
      milestoneId: milestone.id,
      title: milestone.title,
      plannedAmount: planned ? planned.toFixed(2) : null,
      actualAmount: actual.toFixed(2),
      state: budgetState(planned, actual),
      lineItems,
    };
  });
  return { currency: "INR" as const, milestones: rows, unassignedActualAmount: unassignedActual.toFixed(2) };
}

export async function getProjectBudget(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      milestones: { orderBy: budgetMilestoneOrder, select: budgetMilestoneSelect },
      expenses: { select: { id: true, supersedesId: true, submissionId: true, amount: true, activityId: true, milestoneId: true } },
    },
  });
  if (!project) throw new ApiError(404, "not_found", "Project not found.");
  return buildProjectBudget(project.milestones, await countedProjectExpenses(projectId, project.expenses));
}
