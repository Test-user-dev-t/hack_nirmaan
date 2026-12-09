import { z } from "zod";
import { KPI_AGGREGATIONS, KPI_TYPES, REPORTING_FREQUENCIES } from "./enums";
import { optionalText, requiredText } from "./projects";

/* A program template is the starting shape of one kind of work (a school program, a lake
   restoration, a skilling batch). A project copies it when it is created, so editing a template
   never changes a project that already exists. */

const templateKpiSchema = z.object({
  name: requiredText("KPI name", 200),
  unit: requiredText("Unit", 50),
  type: z.enum(KPI_TYPES, "Choose a type."),
  aggregation: z.enum(KPI_AGGREGATIONS, "Choose how values are combined."),
  frequency: z.enum(REPORTING_FREQUENCIES, "Choose how often to report."),
});

const templateMilestoneSchema = z.object({
  title: requiredText("Milestone title", 200),
  description: optionalText(2000),
  dueAfterDays: z.coerce
    .number("Enter the number of days.")
    .int("Use whole days.")
    .min(0, "Days cannot be negative.")
    .max(3650, "That is more than ten years."),
});

function uniqueBy<T>(items: readonly T[], key: (item: T) => string): boolean {
  return new Set(items.map((item) => key(item).toLowerCase())).size === items.length;
}

export const programTemplateSchema = z.object({
  name: requiredText("Program name", 120),
  description: optionalText(2000),
  siteLabel: requiredText("Name for a place of work", 40).default("Site"),
  kpis: z
    .array(templateKpiSchema)
    .max(50)
    .refine((rows) => uniqueBy(rows, (row) => row.name), "Each KPI needs a different name.")
    .default([]),
  milestones: z
    .array(templateMilestoneSchema)
    .max(50)
    .refine((rows) => uniqueBy(rows, (row) => row.title), "Each milestone needs a different title.")
    .default([]),
});
export type ProgramTemplateInput = z.input<typeof programTemplateSchema>;

export interface ProgramTemplateKpi {
  id: string;
  name: string;
  unit: string;
  type: (typeof KPI_TYPES)[number];
  aggregation: (typeof KPI_AGGREGATIONS)[number];
  frequency: (typeof REPORTING_FREQUENCIES)[number];
}

export interface ProgramTemplateMilestone {
  id: string;
  title: string;
  description: string | null;
  dueAfterDays: number;
}

export interface ProgramTemplateSummary {
  id: string;
  name: string;
  description: string | null;
  siteLabel: string;
  kpiCount: number;
  milestoneCount: number;
  projectCount: number;
  archivedAt: string | null;
}

export interface ProgramTemplateDetail extends ProgramTemplateSummary {
  kpis: ProgramTemplateKpi[];
  milestones: ProgramTemplateMilestone[];
}
