import { z } from "zod";
import type { KpiAggregation, KpiType } from "./enums";
import type { MoneyTotals } from "./money";
import { dateField } from "./projects";

/** Bump when the report layout changes, so old snapshots can be told apart. */
export const REPORT_TEMPLATE_VERSION = "2";

export const REPORT_FORMATS = ["pdf", "xlsx"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];
export const reportFormatSchema = z.enum(REPORT_FORMATS, "Choose PDF or Excel.");

export const reportPeriodSchema = z
  .object({
    periodStart: dateField("Period start"),
    periodEnd: dateField("Period end"),
  })
  .refine((data) => data.periodEnd >= data.periodStart, {
    path: ["periodEnd"],
    message: "Period end must be on or after the start.",
  });

export type MilestoneReportStatus = "done" | "overdue" | "not_due";

export const MILESTONE_REPORT_STATUS_LABELS: Record<MilestoneReportStatus, string> = {
  done: "Completed",
  overdue: "Overdue",
  not_due: "Not yet due",
};

export const AGGREGATION_RULE_TEXT: Record<KpiAggregation, string> = {
  CUMULATIVE: "Latest approved value per site, added across sites",
  INCREMENTAL: "Sum of approved values",
};

/**
 * Everything a donor report shows, resolved from approved data only. Stored as the snapshot JSON;
 * the PDF, the Excel file and the screen are all drawn from it.
 */
export interface ReportData {
  templateVersion: string;
  project: { code: string; name: string; description: string | null; startDate: string; endDate: string };
  period: { start: string; end: string };
  funding: { partner: string; grant: string; currency: string; grantTotal: string; allocated: string }[];
  milestones: {
    title: string;
    targetDate: string;
    status: MilestoneReportStatus;
    activitiesCompleted: number;
    activitiesTotal: number;
  }[];
  /** Aggregate figures only. There is no personal beneficiary data. */
  kpis: {
    name: string;
    unit: string;
    type: KpiType;
    aggregation: KpiAggregation;
    rule: string;
    /** Approved figure from submissions inside the period; null when none reported it. */
    inPeriod: string | null;
    /** Approved figure up to the period end. */
    toDate: string;
    target: string | null;
    percentOfTarget: number | null;
  }[];
  notes: { periodStart: string; periodEnd: string; text: string }[];
  /** Only photos with consent for reports. */
  photos: { evidenceId: string; fileName: string; blobKey: string; contentType: string }[];
  approvedSubmissions: number;
  /** Funds and spending up to the period end. Missing in template version 1 snapshots. */
  money?: MoneyTotals & {
    spentInPeriod: string;
    byCategory: { category: string; inPeriod: string; toDate: string }[];
  };
}

export interface ReportMeta {
  versionNo: number | null;
  generatedAt: string;
  generatedByName: string;
}
