import type {
  KpiAggregation,
  KpiType,
  ProjectRole,
  ProjectStatus,
  ReportingFrequency,
} from "@prisma/client";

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
