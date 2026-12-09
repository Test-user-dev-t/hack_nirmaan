import type {
  ProjectHealth,
  ActivityState,
  SubmissionState,
  KpiAggregation,
  KpiType,
  MilestoneStatus,
  ProjectRole,
  ProjectStatus,
  ReportingFrequency,
} from "./enums";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  PARTNERSHIP_MANAGER: "Partnership manager",
  OPS_MANAGER: "Operations manager",
  FIELD_AGENT: "Field agent",
  VIEWER: "Viewer",
};

export const KPI_TYPE_LABELS: Record<KpiType, string> = {
  ACTIVITY: "Activity",
  OUTPUT: "Output",
  OUTCOME: "Outcome",
};

export const KPI_AGGREGATION_LABELS: Record<KpiAggregation, string> = {
  CUMULATIVE: "Cumulative (latest value counts)",
  INCREMENTAL: "Incremental (values are added up)",
};

export const FREQUENCY_LABELS: Record<ReportingFrequency, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  YEARLY: "Yearly",
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: "Upcoming",
  due_soon: "Due soon",
  overdue: "Overdue",
};

export const ACTIVITY_STATE_LABELS: Record<ActivityState, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  BLOCKED: "Blocked",
  COMPLETED: "Completed",
};

export const SUBMISSION_STATE_LABELS: Record<SubmissionState, string> = {
  submitted: "Submitted",
  approved: "Approved",
  changes_requested: "Changes requested",
};

export const PROJECT_HEALTH_LABELS: Record<ProjectHealth, string> = {
  overdue: "Overdue",
  stale: "Stale",
  behind_plan: "Behind plan",
  on_track: "On track",
};
