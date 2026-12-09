import { z } from "zod";
import { expenseSchema, type ExpenseRow } from "./money";
import { dateField, idSchema, saveActivitySchema } from "./projects";
import { inrAmountSchema } from "./workflow-fields";

export const saveLineItemSchema = saveActivitySchema.extend({
  startDate: dateField("Start date").nullable().optional(),
  budgetAmount: inrAmountSchema.nullable().optional(),
}).strict().refine(({ startDate, dueDate }) => !startDate || !dueDate || startDate <= dueDate, {
  path: ["dueDate"],
  message: "Due date cannot be before the start date.",
});

export const lineItemExpenseSchema = expenseSchema.safeExtend({
  activityId: idSchema.nullable().optional(),
}).strict();

export const lineItemParamsSchema = z.strictObject({ projectId: idSchema, activityId: idSchema });
export const projectBudgetParamsSchema = z.strictObject({ id: idSchema });

export type SaveLineItemInput = z.input<typeof saveLineItemSchema>;
export type LineItemExpenseInput = z.input<typeof lineItemExpenseSchema>;

export interface LineItemExpenseDto extends ExpenseRow {
  activityId: string | null;
}

export interface LineItemBudgetDto {
  activityId: string;
  milestoneId: string;
  title: string;
  startDate: string | null;
  dueDate: string | null;
  budgetAmount: string | null;
  spentAmount: string;
  status: "UNBUDGETED" | "ON_TRACK" | "WARNING" | "OVERRUN";
}

export interface ProjectBudgetDto {
  projectId: string;
  currency: "INR";
  milestones: {
    milestoneId: string;
    title: string;
    budgetAmount: string | null;
    spentAmount: string;
    lineItems: LineItemBudgetDto[];
  }[];
}
