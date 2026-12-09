export const PROJECT_PLAN_IMPORT_FIELDS = [
  { key: "milestoneTitle", label: "Milestone title" },
  { key: "milestoneDueDate", label: "Milestone due date" },
  { key: "milestoneDescription", label: "Milestone description" },
  { key: "activityTitle", label: "Activity title" },
  { key: "activityDueDate", label: "Activity due date" },
  { key: "activityOwnerEmail", label: "Activity owner email" },
  { key: "activitySite", label: "Activity site" },
  { key: "expectedEvidence", label: "Expected evidence" },
  { key: "kpiName", label: "Indicator name" },
  { key: "kpiUnit", label: "Indicator unit" },
  { key: "kpiType", label: "Indicator type" },
  { key: "kpiAggregation", label: "Indicator aggregation" },
  { key: "kpiFrequency", label: "Reporting frequency" },
  { key: "kpiTarget", label: "Indicator target" },
  { key: "kpiDeadline", label: "Indicator deadline" },
  { key: "kpiMilestone", label: "Indicator milestone" },
] as const;

export type ProjectPlanImportField = (typeof PROJECT_PLAN_IMPORT_FIELDS)[number]["key"];
export type ProjectPlanImportMapping = Record<ProjectPlanImportField, string | null>;

export interface ProjectPlanImportRow {
  rowNumber: number;
  values: Record<ProjectPlanImportField, string>;
  errors: string[];
  warnings: string[];
}

export interface ProjectPlanImportPreview {
  fileName: string;
  headers: string[];
  rowCount: number;
  validCount: number;
  invalidCount: number;
  rows: ProjectPlanImportRow[];
}

export interface ProjectPlanImportResult {
  importId: string;
  rowsRead: number;
  rowsImported: number;
  rowsSkipped: number;
  milestonesCreated: number;
  activitiesCreated: number;
  indicatorsCreated: number;
  sitesCreated: number;
}
