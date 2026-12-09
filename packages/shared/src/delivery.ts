import { z } from "zod";
import { CHECK_DECISIONS, EXPENSE_CHECK_DECISIONS } from "./enums";
import { dateField, idSchema, optionalText, requiredText } from "./projects";

/* Where and how the work happens: sites, activities, the operations manager's first check of field
   updates, finance's check of spending, and the overviews built on them. */

export const siteSchema = z.object({
  name: requiredText("Name", 120),
  district: optionalText(120),
  state: optionalText(120),
});

export const siteUpdateSchema = siteSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: "Change at least one thing.",
});

export const activitySchema = z.object({
  title: requiredText("Title", 200),
  ownerId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
  siteId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
  dueDate: z.preprocess((value) => (value === "" ? null : value), dateField("Due date").nullish()).transform((v) => v ?? null),
  expectedEvidence: optionalText(500),
});

export const activityUpdateSchema = activitySchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: "Change at least one thing.",
});

const checkComment = z
  .string()
  .trim()
  .max(2000, "Must be 2000 characters or fewer.")
  .nullish()
  .transform((value) => value || null);

/** The operations manager's first check of a field update. */
export const submissionCheckSchema = z
  .object({
    decision: z.enum(CHECK_DECISIONS, "Choose pass or request changes."),
    comment: checkComment,
  })
  .refine((data) => data.decision === "PASSED" || data.comment, {
    path: ["comment"],
    message: "Say what needs to change.",
  });

/** Finance's check of one expense against its bill. */
export const expenseCheckSchema = z
  .object({
    decision: z.enum(EXPENSE_CHECK_DECISIONS, "Choose verified or query."),
    note: checkComment,
  })
  .refine((data) => data.decision === "VERIFIED" || data.note, {
    path: ["note"],
    message: "Say what is wrong or missing.",
  });

export interface SiteRow {
  id: string;
  projectId: string;
  name: string;
  district: string | null;
  state: string | null;
  archivedAt: string | null;
  /** The field coordinators assigned here. */
  coordinators: { userId: string; name: string }[];
}

export interface ActivityRow {
  id: string;
  milestoneId: string;
  title: string;
  ownerId: string | null;
  ownerName: string | null;
  siteId: string | null;
  siteName: string | null;
  dueDate: string | null;
  expectedEvidence: string | null;
  archivedAt: string | null;
}

/** A field update waiting for the operations manager's first check. */
export interface CheckQueueItem {
  submissionId: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  siteName: string | null;
  periodStart: string;
  periodEnd: string;
  submittedAt: string;
  submittedByName: string;
  isCorrection: boolean;
  /** Whole days since it was sent. */
  waitingDays: number;
  /** Waited long enough that the partnership manager may check it. */
  escalated: boolean;
}

/** An expense waiting for finance to check it against its bill. */
export interface ExpenseQueueItem {
  expenseId: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  spentOn: string;
  recordedByName: string;
  hasBill: boolean;
  /** "unchecked" or "queried" (queried and since corrected items are not listed). */
  state: "unchecked" | "queried";
}

export interface OpsProjectOverview {
  projectId: string;
  projectCode: string;
  projectName: string;
  /** Sites with no update for the latest reporting month. */
  sitesNotReported: { siteId: string; name: string }[];
  /** Updates a reviewer sent back that nobody has corrected yet. */
  changesRequested: number;
  /** Updates waiting for the first check. */
  awaitingFirstCheck: number;
  /** Of those, how many have waited past the escalation time. */
  checksOverdue: number;
  openBlockers: number;
  /** Money recorded as spent against what the funders allocated. */
  allocated: string;
  spent: string;
  currency: string;
}

export interface OpsOverview {
  month: { start: string; end: string };
  projects: OpsProjectOverview[];
}

