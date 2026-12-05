import type {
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
};

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  PARTNERSHIP_MANAGER: "Partnership manager",
  OPS_MANAGER: "Operations manager",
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
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: "Upcoming",
  due_soon: "Due soon",
  overdue: "Overdue",
};
