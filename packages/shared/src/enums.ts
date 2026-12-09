/** Mirrors the enums in apps/api/prisma/schema.prisma. */

export const PROJECT_STATUSES = ["DRAFT", "ACTIVE", "ON_HOLD", "COMPLETED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ROLES = ["PARTNERSHIP_MANAGER", "OPS_MANAGER", "VIEWER"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const KPI_TYPES = ["ACTIVITY", "OUTPUT", "OUTCOME"] as const;
export type KpiType = (typeof KPI_TYPES)[number];

export const KPI_AGGREGATIONS = ["CUMULATIVE", "INCREMENTAL"] as const;
export type KpiAggregation = (typeof KPI_AGGREGATIONS)[number];

export const REPORTING_FREQUENCIES = ["MONTHLY", "QUARTERLY"] as const;
export type ReportingFrequency = (typeof REPORTING_FREQUENCIES)[number];

export const REVIEW_DECISIONS = ["APPROVED", "CHANGES_REQUESTED"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const ACTIVITY_STATES = ["NOT_STARTED", "IN_PROGRESS", "BLOCKED", "COMPLETED"] as const;
export type ActivityState = (typeof ACTIVITY_STATES)[number];

export const NOTIFICATION_KINDS = ["SUBMISSION", "REVIEW", "COMMENT", "BLOCKER", "REMINDER", "PLAN"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Computed from the latest review of a submission. Never stored. */
export type SubmissionState = "submitted" | "approved" | "changes_requested";

/** Project health, computed at read time. Listed from most to least severe. */
export const PROJECT_HEALTH = ["overdue", "stale", "behind_plan", "on_track"] as const;
export type ProjectHealth = (typeof PROJECT_HEALTH)[number];

export type MilestoneStatus = "upcoming" | "due_soon" | "overdue";
