import { z } from "zod";
import { idSchema } from "./projects";

export const financialYearSchema = z.string().regex(/^[1-9]\d{3}-\d{2}$/, "Use a financial year such as 2025-26.")
  .refine((value) => (Number(value.slice(0, 4)) + 1) % 100 === Number(value.slice(5)), "The financial year must span consecutive years.");

export function financialYearForDate(date: Date): string {
  const start = date.getUTCFullYear() - (date.getUTCMonth() < 3 ? 1 : 0);
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export const reportStatusGridQuerySchema = z.strictObject({
  fy: financialYearSchema,
  vertical: z.string().trim().min(1).max(160).optional(),
  partnershipManagerId: idSchema.optional(),
  format: z.enum(["json", "xlsx"]).optional(),
});
export type ReportStatusGridQuery = z.infer<typeof reportStatusGridQuerySchema>;

export const REPORT_GRID_COLUMNS = [
  "Apr", "May", "Jun", "Q1",
  "Jul", "Aug", "Sep", "Q2",
  "Oct", "Nov", "Dec", "Q3",
  "Jan", "Feb", "Mar", "Q4",
  "Annual",
] as const;
export type ReportGridColumn = (typeof REPORT_GRID_COLUMNS)[number];

export type ReportGridCell =
  | { status: "SENT"; sentOn: string }
  | { status: "DUE" | "OVERDUE"; dueOn: string }
  | { status: "NOT_APPLICABLE" };

interface GridOption {
  id: string;
  name: string;
}

export interface ReportGridRow {
  projectId: string;
  code: string;
  projectName: string;
  vertical: GridOption | null;
  partners: string[];
  locations: string[];
  partnershipManagers: GridOption[];
  cells: Record<ReportGridColumn, ReportGridCell>;
}

export interface ReportStatusGrid {
  fy: string;
  rows: ReportGridRow[];
  verticals: GridOption[];
  partnershipManagers: GridOption[];
}
