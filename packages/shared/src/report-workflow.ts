import { z } from "zod";
import { REPORTING_FREQUENCIES } from "./enums";
import { dateField, idSchema } from "./projects";
import { workflowTimestampSchema } from "./workflow-fields";

export const REPORT_STATUSES = ["DRAFT", "SUBMITTED", "FINALISED", "SENT"] as const;
export const reportStatusSchema = z.enum(REPORT_STATUSES);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const reportCadenceSchema = z.strictObject({
  frequency: z.enum(REPORTING_FREQUENCIES),
  // Day of the month following the reporting period. Clamp to the last day in shorter months.
  dayOfPeriod: z.int().min(1).max(31),
});
export type ReportCadenceInput = z.input<typeof reportCadenceSchema>;

export type ReportCadenceDto = ReportCadenceInput & { id: string } & (
  | { grantId: string; projectId: null }
  | { projectId: string; grantId: null }
);

export const projectReportCadenceParamsSchema = z.strictObject({ projectId: idSchema });
export const grantReportCadenceParamsSchema = z.strictObject({ grantId: idSchema });
export const reportWorkflowParamsSchema = z.strictObject({ snapshotId: idSchema });
export const reportWorkflowQuerySchema = z.strictObject({ status: reportStatusSchema.optional() });

export const draftReportSchema = z.strictObject({
  periodStart: dateField("Period start"),
  periodEnd: dateField("Period end"),
}).refine((data) => data.periodEnd >= data.periodStart, {
  path: ["periodEnd"],
  message: "Period end must be on or after the period start.",
});

export const markReportSentSchema = z.strictObject({ sentToDonorAt: workflowTimestampSchema });

export interface ReportWorkflowDto {
  id: string;
  projectId: string;
  periodStart: string;
  periodEnd: string;
  versionNo: number;
  status: ReportStatus;
  draftedById: string | null;
  sentToDonorAt: string | null;
}
