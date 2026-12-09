/** Mirrors the enums in apps/api/prisma/schema.prisma. */

export const PROJECT_STATUSES = ["DRAFT", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ROLES = ["PARTNERSHIP_MANAGER", "OPS_MANAGER", "FIELD_AGENT", "VIEWER"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const KPI_TYPES = ["ACTIVITY", "OUTPUT", "OUTCOME"] as const;
export type KpiType = (typeof KPI_TYPES)[number];

export const KPI_AGGREGATIONS = ["CUMULATIVE", "INCREMENTAL"] as const;
export type KpiAggregation = (typeof KPI_AGGREGATIONS)[number];

export const REPORTING_FREQUENCIES = ["MONTHLY", "QUARTERLY", "YEARLY"] as const;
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

export const OPPORTUNITY_STATUSES = ["REQUIREMENT", "FEASIBILITY", "NEGOTIATION", "PROPOSAL_SENT", "APPROVED", "DECLINED", "CONVERTED"] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];
export const INTERACTION_TYPES = ["CALL", "WHATSAPP", "EMAIL", "MEETING", "NOTE"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];
export const CHANGE_REQUEST_TYPES = ["BUDGET_OVERRUN", "TIMELINE_DELAY", "SCOPE_CHANGE", "OTHER"] as const;
export type ChangeRequestType = (typeof CHANGE_REQUEST_TYPES)[number];
export const CHANGE_REQUEST_STATUSES = ["PENDING", "FORWARDED_TO_DONOR", "APPROVED", "REJECTED", "WITHDRAWN"] as const;
export type ChangeRequestStatus = (typeof CHANGE_REQUEST_STATUSES)[number];
export const DONOR_DECISION_OUTCOMES = ["APPROVED", "REJECTED", "REQUESTED_CHANGES"] as const;
export type DonorDecisionOutcome = (typeof DONOR_DECISION_OUTCOMES)[number];
export const ESCALATION_STATUSES = ["OPEN", "RESOLVED"] as const;
export type EscalationStatus = (typeof ESCALATION_STATUSES)[number];
