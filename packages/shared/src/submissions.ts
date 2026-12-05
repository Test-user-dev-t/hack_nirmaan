import { z } from "zod";
import { parseDateOnly } from "./dates";
import { ACTIVITY_STATES } from "./enums";
import { dateField, decimalField, idSchema } from "./projects";
import { confirmUploadSchema } from "./storage";

export const MAX_EVIDENCE_PHOTOS = 10;
const MAX_ENTRIES = 500;

const DECIMAL = /^(\d{1,14})(?:\.(\d{1,4}))?$/;

/** A DECIMAL(18,4) string as a whole number of ten-thousandths, so comparisons are exact. */
function scaled(value: string): bigint | null {
  const match = DECIMAL.exec(value.trim());
  if (!match) return null;
  return BigInt(match[1] + (match[2] ?? "").padEnd(4, "0"));
}

/** True only when both are valid numbers and `value` is smaller than `baseline`. */
export function isLowerValue(value: string, baseline: string): boolean {
  const a = scaled(value);
  const b = scaled(baseline);
  return a !== null && b !== null && a < b;
}

/** Latest approved value of a CUMULATIVE KPI, for one site or project-wide (siteId null). */
export interface Baseline {
  kpiId: string;
  siteId: string | null;
  value: string;
}

export function findBaseline(
  baselines: readonly Baseline[],
  kpiId: string,
  siteId: string | null
): string | null {
  const found = baselines.find((row) => row.kpiId === kpiId && row.siteId === siteId);
  return found?.value ?? null;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .nullish()
    .transform((value) => value || null);

const kpiValueSchema = z.object({
  kpiId: idSchema,
  siteId: optionalText(64),
  value: decimalField("Value", 14, 4),
  decreaseReason: optionalText(500),
});

const activityStatusSchema = z.object({
  activityId: idSchema,
  state: z.enum(ACTIVITY_STATES, "Choose a status."),
  note: optionalText(1000),
});

const evidenceSchema = confirmUploadSchema.extend({
  consentForReports: z.boolean().default(false),
});

/**
 * The rules for one progress submission, used by the web form and by the API.
 * `today` (YYYY-MM-DD) and the approved baselines come from the API.
 */
export function createSubmissionSchema(context: {
  today: string;
  baselines: readonly Baseline[];
}) {
  return z
    .object({
      periodStart: dateField("Period start"),
      periodEnd: dateField("Period end"),
      notes: optionalText(4000),
      supersedesId: optionalText(64),
      values: z.array(kpiValueSchema).max(MAX_ENTRIES),
      activities: z.array(activityStatusSchema).max(MAX_ENTRIES),
      evidence: z
        .array(evidenceSchema)
        .max(MAX_EVIDENCE_PHOTOS, `Add at most ${MAX_EVIDENCE_PHOTOS} photos.`),
    })
    .superRefine((data, ctx) => {
      const fail = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });

      if (data.periodEnd < data.periodStart) {
        fail(["periodEnd"], "Period end cannot be before the period start.");
      }
      if (data.periodEnd > parseDateOnly(context.today)) {
        fail(["periodEnd"], "Period end cannot be in the future.");
      }
      if (data.values.length === 0 && data.activities.length === 0) {
        fail(["values"], "Enter at least one KPI value or activity status.");
      }

      const seen = new Set<string>();
      data.values.forEach((row, index) => {
        const key = `${row.kpiId}|${row.siteId ?? ""}`;
        if (seen.has(key)) fail(["values", index, "value"], "This value is entered twice.");
        seen.add(key);

        const baseline = findBaseline(context.baselines, row.kpiId, row.siteId);
        if (baseline !== null && !row.decreaseReason && isLowerValue(row.value, baseline)) {
          fail(
            ["values", index, "decreaseReason"],
            `This is lower than the last approved value (${baseline}). Explain why.`
          );
        }
      });

      const activityIds = data.activities.map((row) => row.activityId);
      if (new Set(activityIds).size !== activityIds.length) {
        fail(["activities"], "An activity is listed twice.");
      }
      const blobs = data.evidence.map((row) => row.blobName);
      if (new Set(blobs).size !== blobs.length) {
        fail(["evidence"], "A photo is listed twice.");
      }
    });
}

export type SubmissionInput = z.input<ReturnType<typeof createSubmissionSchema>>;
