import { z } from "zod";

// The base64 JSON body must fit through the Next.js rewrite’s 10 MiB limit.
export const WORKBOOK_MAX_BYTES = 7 * 1024 * 1024;
export const WORKBOOK_MAX_BASE64_LENGTH = Math.ceil(WORKBOOK_MAX_BYTES / 3) * 4;

export const workbookUploadSchema = z.strictObject({
  fileName: z.string().trim().min(1).max(255).regex(/^[^/\\\x00-\x1f]+\.xlsx$/i, "Choose an .xlsx workbook."),
  contentBase64: z.string().min(1).max(WORKBOOK_MAX_BASE64_LENGTH).pipe(z.base64()),
});

export const WORKBOOK_VERTICALS = ["Education", "Health", "DEI/HIC", "Disaster Relief", "Environment", "Skills"] as const;
export type WorkbookVertical = typeof WORKBOOK_VERTICALS[number];
export type WorkbookUpload = z.infer<typeof workbookUploadSchema>;

export interface WorkbookSourceRow {
  sheet: string;
  row: number;
}

export interface WorkbookProblem {
  field: string;
  severity: "error" | "warning";
  message: string;
}

export interface WorkbookPerson {
  field: "Project lead" | "Vertical lead" | "Partnership manager" | "Finance POC";
  name: string;
  matchedName: string | null;
}

export interface WorkbookProjectRow extends WorkbookSourceRow {
  donor: string;
  project: string;
  site: string;
  vertical: WorkbookVertical;
  district: string | null;
  state: string | null;
  startDate: string | null;
  endDate: string | null;
  status: "DRAFT" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | null;
  mouDuration: string | null;
  details: {
    program: string | null;
    beneficiaries: number | null;
    financialYear: string | null;
    type: string | null;
    mouChecked: string | null;
    renewalStatus: string | null;
    remarks: string | null;
  };
  people: WorkbookPerson[];
  problems: WorkbookProblem[];
}

export interface WorkbookLineItemRow extends WorkbookSourceRow {
  donor: string;
  project: string;
  site: string;
  vertical: WorkbookVertical;
  title: string;
  startDate: string | null;
  endDate: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED" | null;
  details: {
    statusText: string | null;
    rag: string | null;
    reason: string | null;
  };
  monthUpdates: { date: string; text: string }[];
  people: WorkbookPerson[];
  problems: WorkbookProblem[];
}

export interface WorkbookPreview {
  donors: string[];
  projects: WorkbookProjectRow[];
  lineItems: WorkbookLineItemRow[];
  monthUpdateCount: number;
  errorCount: number;
  warningCount: number;
  unmatchedPeople: (WorkbookSourceRow & { field: WorkbookPerson["field"]; name: string })[];
}

export interface WorkbookCommit {
  importId: string | null;
  donorsCreated: number;
  projectsCreated: number;
  projectsUpdated: number;
  lineItemsCreated: number;
  lineItemsUpdated: number;
  notesCreated: number;
  unmatchedPeople: WorkbookPreview["unmatchedPeople"];
}
