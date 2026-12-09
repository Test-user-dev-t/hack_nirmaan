import type { z } from "zod";
import { activitySchema, type ActivityRow } from "./delivery";
import { expenseSchema } from "./money";
import { dateField, decimalField, idSchema } from "./projects";

const lineItemFields = activitySchema.extend({
  startDate: dateField("Start date").nullish(),
  budgetAmount: decimalField("Line item budget", 12, 2).nullish(),
}).strict();

function hasValidDates({ startDate, dueDate }: { startDate?: Date | null; dueDate?: Date | null }): boolean {
  return !startDate || !dueDate || startDate <= dueDate;
}

const dateIssue = { path: ["dueDate"], message: "Due date must be on or after the start date." };

export const lineItemSchema = lineItemFields.refine(hasValidDates, dateIssue);

/** When only one date changes, validate the merged dates against the stored line item. */
export const lineItemUpdateSchema = lineItemFields.partial()
  .refine((data) => Object.keys(data).length > 0, { message: "Change at least one line item field." })
  .refine(hasValidDates, dateIssue);

export const lineItemExpenseSchema = expenseSchema.safeExtend({ activityId: idSchema.nullish() }).strict();

export type LineItemInput = z.input<typeof lineItemSchema>;
export type LineItemUpdateInput = z.input<typeof lineItemUpdateSchema>;
export type LineItemExpenseInput = z.input<typeof lineItemExpenseSchema>;

export interface LineItemDto extends ActivityRow {
  startDate: string | null;
  budgetAmount: string | null;
}

export interface LineItemBudgetDto {
  currency: "INR";
  milestones: {
    milestoneId: string;
    title: string;
    plannedAmount: string | null;
    actualAmount: string;
    lineItems: {
      activityId: string;
      title: string;
      plannedAmount: string | null;
      actualAmount: string;
      status: "UNBUDGETED" | "ON_TRACK" | "WARNING" | "OVERRUN";
    }[];
  }[];
}
