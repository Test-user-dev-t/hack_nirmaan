import { z } from "zod";
import { requiredText } from "./projects";

/* Lists an organisation keeps for itself. Entries are archived, never renamed or deleted, because
   past records keep the name they were filed under. */

export const expenseCategorySchema = z.object({
  name: requiredText("Category name", 60),
});

export const reportKindSchema = z.object({
  label: requiredText("Report name", 80),
});

export interface ExpenseCategoryRow {
  id: string;
  name: string;
  archivedAt: string | null;
}

export interface ReportKindRow {
  id: string;
  /** Stable code the API uses, such as UTILISATION. */
  key: string;
  label: string;
  archivedAt: string | null;
}
