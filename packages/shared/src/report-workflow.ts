import { z } from "zod";
import { REPORTING_FREQUENCIES, type ReportingFrequency } from "./enums";
import { pageQuerySchema } from "./pagination";

export const REPORT_STATUSES = ["DRAFT", "SUBMITTED", "FINALISED", "SENT"] as const;
export const reportStatusSchema = z.enum(REPORT_STATUSES);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

const nextStatus: Record<ReportStatus, ReportStatus | undefined> = {
  DRAFT: "SUBMITTED",
  SUBMITTED: "FINALISED",
  FINALISED: "SENT",
  SENT: undefined,
};

export function canTransitionReport(from: ReportStatus, to: ReportStatus): boolean {
  return nextStatus[from] === to;
}

const maxDaysInPeriod: Record<ReportingFrequency, number> = {
  MONTHLY: 31,
  QUARTERLY: 92,
  YEARLY: 366,
};

/** The day is counted from 1 in the calendar period. Clamp it to the last day of shorter periods. */
export const reportCadenceSchema = z.strictObject({
  frequency: z.enum(REPORTING_FREQUENCIES),
  dayOfPeriod: z.number().int().min(1),
}).refine(({ frequency, dayOfPeriod }) => dayOfPeriod <= maxDaysInPeriod[frequency], {
  path: ["dayOfPeriod"],
  message: "Choose a day inside the reporting period.",
});

export type ReportCadence = z.infer<typeof reportCadenceSchema>;

/** A null project cadence inherits its grant cadence; a null grant cadence leaves dues manual. */
export const setReportCadenceSchema = z.strictObject({ cadence: reportCadenceSchema.nullable() });
export type SetReportCadenceInput = z.input<typeof setReportCadenceSchema>;

export const reportWorkflowListQuerySchema = pageQuerySchema.omit({ q: true }).extend({
  status: reportStatusSchema.optional(),
}).strict();

export const markReportSentSchema = z.strictObject({
  sentToDonorAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
});
export type MarkReportSentInput = z.input<typeof markReportSentSchema>;

export interface ReportWorkflowDto {
  id: string;
  projectId: string;
  periodStart: string;
  periodEnd: string;
  versionNo: number;
  status: ReportStatus;
  draftedById: string | null;
  generatedById: string;
  generatedAt: string;
  sentToDonorAt: string | null;
}
