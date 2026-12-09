import { z } from "zod";
import type { KpiAggregation } from "./enums";
import { idSchema } from "./projects";

/*
 * The funder portal. Verified figures only: no submissions, reviews, comments or staff names.
 * Money fields are null unless the contact may see financials.
 */

export const DONOR_STANDING_LINE =
  "Every figure here has been checked by Nirmaan's partnerships team. Figures awaiting checks are not shown.";

export const DONOR_AGGREGATION_TEXT: Record<KpiAggregation, string> = {
  CUMULATIVE: "Counts the latest verified total",
  INCREMENTAL: "Adds up each period",
};

/** Where a figure comes from, without names, comments or submission ids. */
export interface DonorProvenance {
  reportedOn: string | null;
  verifiedOn: string | null;
  photoCount: number;
}

export interface DonorIndicator {
  id: string;
  name: string;
  unit: string;
  aggregation: KpiAggregation;
  achieved: string;
  target: string | null;
  /** The planned figure for now, when a plan was set. Drawn as the marker on the bar. */
  planned: string | null;
  provenance: DonorProvenance;
}

export interface DonorProjectRow {
  id: string;
  name: string;
  location: string | null;
  lead: DonorIndicator | null;
  lastVerifiedOn: string | null;
}

export interface DonorGrantCard {
  id: string;
  title: string;
  currency: string;
  /** Null when this contact may not see money figures. */
  amountCommitted: string | null;
  startDate: string;
  endDate: string | null;
  projects: DonorProjectRow[];
}

export interface DonorOverview {
  partners: { id: string; name: string }[];
  grantCount: number;
  projectCount: number;
  lastVerifiedOn: string | null;
  canSeeFinancials: boolean;
  grants: DonorGrantCard[];
}

export interface DonorMilestone {
  title: string;
  targetDate: string;
  done: boolean;
  activitiesCompleted: number;
  activitiesTotal: number;
}

export interface DonorPhoto {
  id: string;
  caption: string;
  date: string;
  url: string;
}

export interface DonorTargetChange {
  kpiName: string;
  unit: string;
  version: number;
  fromTarget: string;
  toTarget: string;
  fromDeadline: string;
  toDeadline: string;
  changedOn: string;
  reason: string;
}

export interface DonorMoney {
  currency: string;
  allocated: string;
  received: string;
  spent: string;
}

export interface DonorProjectDetail {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  startDate: string;
  endDate: string;
  lastVerifiedOn: string | null;
  indicators: DonorIndicator[];
  milestones: DonorMilestone[];
  photos: DonorPhoto[];
  targetChanges: DonorTargetChange[];
  /** Null unless this contact may see money figures. */
  money: DonorMoney | null;
}

export interface DonorReportItem {
  id: string;
  projectId: string;
  projectName: string;
  versionNo: number;
  periodStart: string;
  periodEnd: string;
  issuedOn: string;
  /** When this contact (or a colleague at the same funder) confirmed they read it; null if not yet. */
  acknowledgedAt: string | null;
  messageCount: number;
}

/** A funder contact confirms they received and read an issued report. */
export const acknowledgeReportSchema = z.object({
  note: z.string().trim().max(500, "Keep the note under 500 characters.").optional().transform((v) => v || null),
});

/** A question or reply on an issued report. */
export const reportMessageSchema = z.object({
  body: z.string().trim().min(1, "Write your message.").max(2000, "Keep the message under 2000 characters."),
});

/** Staff reply to one funder's thread. */
export const staffReportReplySchema = reportMessageSchema.extend({ partnerId: idSchema });

export interface ReportMessageRow {
  id: string;
  /** A funder sees "Nirmaan team" for staff; staff see real names. */
  authorName: string;
  fromFunder: boolean;
  body: string;
  createdAt: string;
}

export interface ReportAcknowledgementRow {
  /** Staff only see who; the funder sees "you" and colleagues by name too. */
  name: string;
  funderName: string;
  note: string | null;
  createdAt: string;
}

/** One report's conversation with one funder. */
export interface ReportThread {
  funderName: string;
  acknowledgements: ReportAcknowledgementRow[];
  messages: ReportMessageRow[];
}

/** What staff see about issuing on a report snapshot. */
export interface ReportIssueInfo {
  issuedAt: string;
  issuedByName: string;
}

/** Shown in the "Issue to funder" confirmation: who will gain access. */
export interface ReportIssueAudience {
  partners: { name: string; contacts: { name: string; email: string }[] }[];
}
