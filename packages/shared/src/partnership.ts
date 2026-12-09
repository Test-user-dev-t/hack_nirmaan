import { z } from "zod";
import { dateField, decimalField, idSchema, requiredText } from "./projects";

/* The partnership manager's side of a grant: when money is expected, when reports are owed, and
   one view across funders. Plans are never edited; a wrong row is cancelled and re-added. */

export const instalmentSchema = z.object({
  label: requiredText("Label", 200),
  dueOn: dateField("Due date"),
  amount: decimalField("Amount", 12, 2).refine((value) => Number(value) > 0, "Amount must be more than 0."),
});

export const cancelPlanSchema = z.object({
  reason: requiredText("Reason", 500),
});

export const REPORT_DUE_KINDS = ["PROGRESS", "UTILISATION", "ANNUAL"] as const;
export type ReportDueKind = (typeof REPORT_DUE_KINDS)[number];

export const REPORT_DUE_KIND_LABELS: Record<ReportDueKind, string> = {
  PROGRESS: "Progress report",
  UTILISATION: "Utilisation certificate",
  ANNUAL: "Annual report",
};

export const reportDueSchema = z
  .object({
    kind: z.enum(REPORT_DUE_KINDS, "Choose the kind of report."),
    grantId: idSchema.nullish().or(z.literal("")).transform((value) => value || null),
    periodStart: dateField("Period start"),
    periodEnd: dateField("Period end"),
    dueOn: dateField("Due date"),
  })
  .refine((data) => data.periodEnd >= data.periodStart, {
    path: ["periodEnd"],
    message: "Period end must be on or after the period start.",
  })
  .refine((data) => data.dueOn >= data.periodEnd, {
    path: ["dueOn"],
    message: "A report cannot be due before its period ends.",
  });

/** Days ahead at which a report counts as "due soon". */
export const REPORT_DUE_SOON_DAYS = 14;

export type InstalmentStatus = "upcoming" | "partly_received" | "received" | "overdue" | "cancelled";

export interface InstalmentRow {
  id: string;
  grantId: string;
  label: string;
  dueOn: string;
  amount: string;
  /** Money recorded against this instalment, reversals netted off. */
  received: string;
  outstanding: string;
  status: InstalmentStatus;
  daysOverdue: number | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface GrantInstalments {
  grantId: string;
  grantTitle: string;
  partnerName: string;
  currency: string;
  totalAmount: string;
  /** Sum of instalments that are not cancelled. */
  scheduled: string;
  /** Grant amount not yet placed in the schedule. */
  unscheduled: string;
  instalments: InstalmentRow[];
}

export type ReportDueStatus = "upcoming" | "due_soon" | "overdue" | "met" | "cancelled";

export interface ReportDueRow {
  id: string;
  projectId: string;
  grantId: string | null;
  kind: ReportDueKind;
  periodStart: string;
  periodEnd: string;
  dueOn: string;
  status: ReportDueStatus;
  /** Days until the due date; negative once past it. Null when met or cancelled. */
  daysUntilDue: number | null;
  /** The issued report that covers the period, once there is one. */
  metBy: { snapshotId: string; issuedAt: string } | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface FunderMoney {
  currency: string;
  committed: string;
  allocatedToProjects: string;
  received: string;
  /** Scheduled instalments not yet received, and the part of that already past its date. */
  outstanding: string;
  overdue: string;
}

export interface FunderNextInstalment {
  instalmentId: string;
  grantId: string;
  grantTitle: string;
  label: string;
  dueOn: string;
  outstanding: string;
  currency: string;
}

export interface FunderNextReport {
  reportDueId: string;
  projectId: string | null;
  projectLabel: string;
  kind: ReportDueKind;
  dueOn: string;
  status: ReportDueStatus;
}

export interface FunderPortfolioRow {
  partnerId: string;
  name: string;
  grantCount: number;
  projectCount: number;
  money: FunderMoney[];
  /**
   * Spending on the projects this funder supports, in the project's own currency. A project with
   * several funders is counted whole in each, so this is not this funder's share.
   */
  spentOnFundedProjects: { currency: string; amount: string };
  grantsWithoutSchedule: number;
  overdueInstalments: number;
  nextInstalment: FunderNextInstalment | null;
  overdueReports: number;
  nextReport: FunderNextReport | null;
}

export interface FunderPortfolio {
  funders: FunderPortfolioRow[];
}
