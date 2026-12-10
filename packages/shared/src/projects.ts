import { z } from "zod";
import { parseDateOnly } from "./dates";
import { KPI_AGGREGATIONS, KPI_TYPES, PROJECT_HEALTH, PROJECT_STATUSES, REPORTING_FREQUENCIES } from "./enums";
import { pageQuerySchema } from "./pagination";

export const idSchema = z.string().trim().min(1).max(64);

export const PROJECT_LIST_SORTS = ["code", "name", "health"] as const;
export const projectListQuerySchema = pageQuerySchema.extend({
  health: z.enum(PROJECT_HEALTH).or(z.literal("")).optional(),
  programId: idSchema.or(z.literal("")).optional(),
  status: z.enum(PROJECT_STATUSES).or(z.literal("")).optional(),
  sort: z.enum(PROJECT_LIST_SORTS).or(z.literal("")).optional(),
}).strict();

export type ProjectListFilters = Pick<z.infer<typeof projectListQuerySchema>, "q" | "health" | "programId" | "status" | "sort">;

export const PROJECT_TABS = ["overview", "milestones", "kpis", "progress", "funds", "reports", "team"] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];
export const projectTabSchema = z.enum(PROJECT_TABS).catch("overview");

export function requiredText(label: string, max: number) {
  return z
    .string(`${label} is required.`)
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);
}

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => value || null);

export function dateField(label: string) {
  return z.iso.date(`${label} must be a valid date.`).transform(parseDateOnly);
}

/** Decimal kept as a string so no precision is lost before it reaches Postgres. */
export function decimalField(label: string, wholeDigits: number, decimals: number) {
  const pattern = new RegExp(`^\\d{1,${wholeDigits}}(\\.\\d{1,${decimals}})?$`);
  return z
    .string(`${label} is required.`)
    .trim()
    .regex(
      pattern,
      `${label} must be a number of 0 or more, without commas, with up to ${decimals} decimal places.`
    );
}

/** Which template KPIs a new project takes up, with the target each needs. */
export const kpiTargetSchema = z.object({
  templateKpiId: idSchema,
  targetValue: decimalField("Target", 14, 4),
  /** Defaults to the project end date. */
  deadline: z.iso.date("Deadline must be a valid date.").transform(parseDateOnly).optional(),
});
export type KpiTargetInput = z.input<typeof kpiTargetSchema>;

export const createProjectSchema = z
  .object({
    code: requiredText("Project code", 32)
      .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers and hyphens.")
      .transform((value) => value.toUpperCase()),
    name: requiredText("Project name", 200),
    description: optionalText(2000),
    grantId: z
      .string("Choose a partner grant.")
      .trim()
      .min(1, "Choose a partner grant.")
      .max(64),
    fundingAmount: decimalField("Sanctioned amount", 12, 2).refine(
      (value) => Number(value) > 0,
      "Sanctioned amount must be more than 0."
    ),
    startDate: dateField("Start date"),
    endDate: dateField("End date"),
    memberIds: z
      .array(idSchema)
      .max(100)
      .transform((ids) => [...new Set(ids)]),
    /** Start from a program template: its milestones, site name and chosen KPIs are copied in. */
    programTemplateId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
    kpiTargets: z.array(kpiTargetSchema).max(50).default([]),
  })
  .refine((data) => data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "End date cannot be before the start date.",
  });

export const addMilestoneSchema = z.object({
  title: requiredText("Title", 200),
  description: optionalText(2000),
  targetDate: dateField("Due date"),
});

export const addKpiSchema = z.object({
  name: requiredText("KPI name", 200),
  unit: requiredText("Unit", 50),
  type: z.enum(KPI_TYPES, "Choose a type."),
  aggregation: z.enum(KPI_AGGREGATIONS, "Choose how values are combined."),
  frequency: z.enum(REPORTING_FREQUENCIES, "Choose how often to report."),
  milestoneId: optionalText(64),
  targetValue: decimalField("Target", 14, 4),
  deadline: dateField("Deadline"),
});

export const changeTargetSchema = z.object({
  targetValue: decimalField("New target", 14, 4),
  deadline: dateField("Deadline"),
  reason: requiredText("Reason for the change", 500),
});
