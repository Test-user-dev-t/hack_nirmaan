import { z } from "zod";
import type { ActivityState } from "./enums";

const RAG_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;

export const PORTFOLIO_VERTICALS = ["Education", "Health", "DEI/HIC", "Disaster Relief", "Environment", "Skills"] as const;

export const RAG_STATUSES = ["RED", "AMBER", "GREEN", "COMPLETED", "UNKNOWN"] as const;
export type RagStatus = (typeof RAG_STATUSES)[number];
export type RagAttentionStatus = "RED" | "AMBER";

export const RAG_LABELS: Record<RagStatus, string> = {
  RED: "Red",
  AMBER: "Amber",
  GREEN: "Green",
  COMPLETED: "Completed",
  UNKNOWN: "Unknown",
};

export const RAG_DESCRIPTIONS: Record<RagStatus, string> = {
  RED: "Overdue",
  AMBER: "At risk",
  GREEN: "On track",
  COMPLETED: "Completed",
  UNKNOWN: "Unknown",
};

interface LineItemRagInput {
  /** Date-only values represented at UTC midnight, using the organisation's calendar. */
  today: Date;
  startDate: Date | null;
  endDate: Date | null;
  latestUpdateDate: Date | null;
  createdDate: Date;
  state: ActivityState | null;
}

export interface LineItemRag {
  status: RagStatus;
  reasons: string[];
}

/** A deadline becomes overdue the day after it passes. A completed item stays completed. */
export function computeLineItemRag(input: LineItemRagInput): LineItemRag {
  const { today, startDate, endDate, latestUpdateDate, state } = input;
  if (state === "COMPLETED") return { status: "COMPLETED", reasons: [] };

  const overdue: string[] = [];
  if (startDate && startDate < today && (!state || state === "NOT_STARTED")) {
    overdue.push("Didn't start on time");
  }
  if (endDate && endDate < today) overdue.push("Didn't end on time");
  if (overdue.length) return { status: "RED", reasons: overdue };

  const risk: string[] = [];
  if (endDate && endDate.getTime() - today.getTime() <= RAG_WINDOW_DAYS * DAY_MS) {
    risk.push("Due within 14 days");
  }
  const lastActivity = latestUpdateDate ?? startDate ?? input.createdDate;
  if (lastActivity && today.getTime() - lastActivity.getTime() >= RAG_WINDOW_DAYS * DAY_MS) {
    risk.push("No update in 14 days");
  }
  if (risk.length) return { status: "AMBER", reasons: risk };

  return { status: endDate ? "GREEN" : "UNKNOWN", reasons: [] };
}

/** All items must be complete for the project to be complete. An empty plan has unknown health. */
export function computeProjectRag(statuses: readonly RagStatus[]): RagStatus {
  for (const status of ["RED", "AMBER", "UNKNOWN", "GREEN"] as const) {
    if (statuses.includes(status)) return status;
  }
  return statuses.length ? "COMPLETED" : "UNKNOWN";
}

const filterValue = z.string().trim().max(200).transform((value) => value || undefined).optional();

export const portfolioRagQuerySchema = z.strictObject({
  vertical: filterValue,
  donor: filterValue,
  district: filterValue,
});
export type PortfolioRagQuery = z.infer<typeof portfolioRagQuerySchema>;

export interface PortfolioRagProject {
  id: string;
  code: string;
  name: string;
  vertical: string;
  donors: { id: string; name: string }[];
  districts: string[];
  status: RagStatus;
  canOpenProject: boolean;
  attention: (LineItemRag & { id: string; title: string; site: string | null; status: RagAttentionStatus })[];
}

export interface PortfolioRagResponse {
  asOf: string;
  verticals: { vertical: string; counts: Record<RagStatus, number> }[];
  projects: PortfolioRagProject[];
  filters: {
    verticals: string[];
    donors: { id: string; name: string }[];
    districts: string[];
  };
}
