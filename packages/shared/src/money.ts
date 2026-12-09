import { z } from "zod";
import { dateField, decimalField, idSchema, optionalText, requiredText } from "./projects";

export const EXPENSE_CATEGORIES = [
  "Staff",
  "Equipment",
  "Training",
  "Travel",
  "Materials",
  "Administration",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

const amount = (label: string) => decimalField(label, 12, 2);

export const receiptSchema = z.object({
  grantId: z.string("Choose the grant the money came from.").trim().min(1, "Choose the grant the money came from.").max(64),
  amount: amount("Amount").refine((value) => Number(value) > 0, "Amount must be more than 0."),
  receivedOn: dateField("Date received"),
  reference: optionalText(100),
});

/** Correct a receipt: cancel it, or cancel it and record the right figures. */
export const receiptCorrectionSchema = z.union([
  z.object({ cancel: z.literal(true) }),
  receiptSchema.extend({ cancel: z.literal(false).optional() }),
]);

export const expenseSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES, "Choose a category."),
    description: requiredText("Description", 450),
    amount: amount("Amount"),
    spentOn: dateField("Date spent"),
    milestoneId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
    activityId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
    supersedesId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
  })
  .refine((data) => data.supersedesId || Number(data.amount) > 0, {
    path: ["amount"],
    message: "Amount must be more than 0.",
  });

export interface ReceiptRow {
  id: string;
  grantId: string;
  grantTitle: string;
  amount: string;
  receivedOn: string;
  reference: string | null;
  recordedByName: string;
  createdAt: string;
  /** Set on a reversal row: the receipt it cancels. */
  reversesId: string | null;
  /** Set on a receipt that was cancelled by a reversal. */
  reversedById: string | null;
}

export interface ExpenseRow {
  id: string;
  category: string;
  description: string;
  amount: string;
  spentOn: string;
  milestoneId: string | null;
  milestoneTitle: string | null;
  activityId: string | null;
  activityTitle: string | null;
  recordedByName: string;
  createdAt: string;
  supersedesId: string | null;
  supersededById: string | null;
}

export interface GrantMoney {
  grantId: string;
  title: string;
  partnerName: string;
  allocated: string;
  received: string;
  notYetReceived: string;
}

export interface MoneyTotals {
  currency: string;
  received: string;
  spent: string;
  balance: string;
  grants: GrantMoney[];
}

export interface ProjectMoney extends MoneyTotals {
  receipts: ReceiptRow[];
  expenses: ExpenseRow[];
  grantOptions: { id: string; label: string }[];
  milestoneOptions: { id: string; label: string }[];
  activityOptions: { id: string; label: string }[];
  lineItemBudgets: LineItemBudget[];
}

export interface LineItemBudget {
  activityId: string;
  activityTitle: string;
  milestoneTitle: string;
  planned: string | null;
  actual: string;
  utilization: number | null;
  alert: "ok" | "near_limit" | "over_budget" | "unbudgeted";
}
