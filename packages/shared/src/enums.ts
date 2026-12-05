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

export type MilestoneStatus = "upcoming" | "due_soon" | "overdue";
