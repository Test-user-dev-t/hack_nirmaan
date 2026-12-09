import { z } from "zod";
import { parseDateOnly, toDateOnly } from "./dates";
import type { ExpenseCategory } from "./money";
import type { ActivityState, KpiAggregation, SubmissionState } from "./enums";
import { dateField, idSchema } from "./projects";
import { confirmUploadSchema } from "./storage";
import { MAX_EVIDENCE_PHOTOS, isLowerValue, type Baseline, findBaseline } from "./submissions";

/*
 * The field coordinator's app. Plain words only: "people helped", "what happened", "send update".
 * A coordinator never sees targets, percentages, other sites or project totals, so none of the
 * types below carry them.
 */

/** The sending app's own id for one update or blocker, so a retry after a dropped signal stores it once. */
export const clientIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,64}$/, "Use 8 to 64 letters, numbers, dashes or underscores.");

/** When the coordinator's phone says it was written (ISO time). Kept apart from the server's own time. */
const capturedAtSchema = z.iso.datetime({ offset: true, message: "Use an ISO date and time." }).transform((v) => new Date(v));

/** A problem a field coordinator raises without waiting for month-end. */
export const fieldBlockerSchema = z.object({
  body: z.string().trim().min(1, "Say what is stuck.").max(1000, "Keep this under 1000 characters."),
  activityId: idSchema.nullish().transform((v) => v ?? null),
  clientId: clientIdSchema.optional(),
});

/** A coordinator's own blocker, in their words: open or sorted. No staff names. */
export interface FieldBlocker {
  id: string;
  body: string;
  activityTitle: string | null;
  raisedAt: string;
  resolved: boolean;
  resolvedAt: string | null;
}

/** The three answers a coordinator gives for each assigned activity. */
export const FIELD_OUTCOMES = ["done", "partly", "not_done"] as const;
export type FieldOutcome = (typeof FIELD_OUTCOMES)[number];

export const FIELD_OUTCOME_LABELS: Record<FieldOutcome, string> = {
  done: "Done",
  partly: "Partly done",
  not_done: "Not done",
};

/** Stored as the existing activity states, so reviewers and reports read them unchanged. */
export const FIELD_OUTCOME_STATE: Record<FieldOutcome, ActivityState> = {
  done: "COMPLETED",
  partly: "IN_PROGRESS",
  not_done: "NOT_STARTED",
};

export function fieldOutcomeFor(state: ActivityState): FieldOutcome {
  if (state === "COMPLETED") return "done";
  if (state === "IN_PROGRESS") return "partly";
  return "not_done";
}

/** How a coordinator's own update reads back to them. "Approved" is "Verified" in their words. */
export const FIELD_STATE_LABELS: Record<SubmissionState, string> = {
  submitted: "Submitted",
  approved: "Verified",
  changes_requested: "Changes asked for",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "November 2026" for a period starting on 2026-11-01. */
export function periodLabel(periodStart: string): string {
  const [year, month] = periodStart.split("-").map(Number);
  return `${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** The calendar month that contains `date` (YYYY-MM-DD), as start and end dates. */
export function monthOf(date: string): { start: string; end: string } {
  const [year, month] = date.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start: toDateOnly(start), end: toDateOnly(end) };
}

/** The last `count` whole months before `today`, newest first. A month must be over to be reported. */
export function reportableMonths(today: string, count = 3): { start: string; end: string; label: string }[] {
  const current = monthOf(today);
  const months: { start: string; end: string; label: string }[] = [];
  let cursor = parseDateOnly(current.start);
  for (let i = 0; i < count; i += 1) {
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
    const month = monthOf(toDateOnly(cursor));
    months.push({ ...month, label: periodLabel(month.start) });
    cursor = parseDateOnly(month.start);
  }
  return months;
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .nullish()
    .transform((value) => value || null);

const peopleCount = z
  .string("Enter a number.")
  .trim()
  .regex(/^\d{1,12}(\.\d{1,4})?$/, "Enter a whole number of 0 or more, without commas.");

const money = z
  .string("Enter an amount.")
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount in rupees, without commas.")
  .refine((value) => Number(value) > 0, "The amount must be more than 0.");

const fieldActivitySchema = z.object({
  activityId: idSchema,
  outcome: z.enum(FIELD_OUTCOMES, "Choose Done, Partly done or Not done."),
  note: text(1000),
});

const fieldValueSchema = z.object({
  kpiId: idSchema,
  value: peopleCount,
  decreaseReason: text(500),
});

const fieldExpenseSchema = z.object({
  amount: money,
  category: z.string("Choose what the money was for.").trim().min(1, "Choose what the money was for.").max(60),
  note: text(300),
});

const fieldEvidenceSchema = confirmUploadSchema.extend({
  consentForReports: z.boolean().default(false),
});

/**
 * One field update, used by the form and the API. `today` and the last verified figures for the
 * coordinator's own site come from the API.
 */
export function fieldSubmissionSchema(context: { today: string; baselines: readonly Baseline[] }) {
  return z
    .object({
      siteId: idSchema,
      periodStart: dateField("Month"),
      periodEnd: dateField("Month"),
      activities: z.array(fieldActivitySchema).max(100),
      values: z.array(fieldValueSchema).max(100),
      expenses: z.array(fieldExpenseSchema).max(50, "Add at most 50 spending lines."),
      evidence: z.array(fieldEvidenceSchema).max(MAX_EVIDENCE_PHOTOS, `Add at most ${MAX_EVIDENCE_PHOTOS} photos.`),
      notes: text(4000),
      clientId: clientIdSchema.optional(),
      capturedAt: capturedAtSchema.optional(),
    })
    .superRefine((data, ctx) => {
      const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });

      if (data.periodEnd < data.periodStart) fail(["periodEnd"], "Choose a month.");
      if (data.periodEnd > parseDateOnly(context.today)) fail(["periodEnd"], "You can only report a month that has ended.");
      if (data.activities.length === 0 && data.values.length === 0) {
        fail(["activities"], "Tell us about at least one activity or number.");
      }

      data.activities.forEach((row, index) => {
        if (row.outcome !== "done" && !row.note) {
          fail(["activities", index, "note"], "Say briefly what happened.");
        }
      });
      if (new Set(data.activities.map((row) => row.activityId)).size !== data.activities.length) {
        fail(["activities"], "An activity is listed twice.");
      }

      const seen = new Set<string>();
      data.values.forEach((row, index) => {
        if (seen.has(row.kpiId)) fail(["values", index, "value"], "This number is entered twice.");
        seen.add(row.kpiId);
        const baseline = findBaseline(context.baselines, row.kpiId, data.siteId);
        if (baseline !== null && !row.decreaseReason && isLowerValue(row.value, baseline)) {
          fail(
            ["values", index, "decreaseReason"],
            `This is lower than the last checked figure for your site (${baseline}). Say why.`
          );
        }
      });

      if (new Set(data.evidence.map((row) => row.blobName)).size !== data.evidence.length) {
        fail(["evidence"], "A photo is added twice.");
      }
    });
}

export type FieldSubmissionInput = z.input<ReturnType<typeof fieldSubmissionSchema>>;

// ---------------------------------------------------------------------------------------------
// Responses

export interface FieldActivity {
  id: string;
  title: string;
  /** The latest word for it: Done, Partly done, Not done, or null when never reported. */
  outcome: FieldOutcome | null;
}

/** A number the coordinator reports. `lastVerified` is their own site's last checked figure only. */
export interface FieldKpi {
  id: string;
  name: string;
  unit: string;
  aggregation: KpiAggregation;
  lastVerified: string | null;
}

export interface FieldUpdate {
  id: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  submittedAt: string;
  state: SubmissionState;
  /** Only on "changes asked for": what the reviewer wrote. Never the reviewer's name. */
  reviewerComment: string | null;
  notes: string | null;
  activities: { activityId: string; outcome: FieldOutcome; note: string | null }[];
  values: { kpiId: string; value: string }[];
  expenses: { amount: string; category: ExpenseCategory | string; note: string }[];
  /** True once a correction has been sent for it. */
  corrected: boolean;
}

export interface FieldToday {
  site: { id: string; name: string };
  project: { id: string; name: string };
  today: string;
  /** The month waiting for an update, or null when every recent month has one. */
  due: { start: string; end: string; label: string } | null;
  months: { start: string; end: string; label: string }[];
  activities: FieldActivity[];
  kpis: FieldKpi[];
  baselines: Baseline[];
  expenseCategories: readonly ExpenseCategory[];
  recent: FieldUpdate[];
}
