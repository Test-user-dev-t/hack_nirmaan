import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { z } from "zod";
import { ACTIVITY_STATES, dateField, idSchema, lineItemSchema, requiredText, toDateOnly } from "@nirman/shared";
import { ApiError } from "@/http/errors";

const MAX_ENCODED_BYTES = 96_000;
const MAX_ROWS = 250;

export const lineItemImportSchema = z.strictObject({
  format: z.enum(["csv", "xlsx"]),
  fileBase64: z.string().min(1).max(MAX_ENCODED_BYTES).pipe(z.base64()),
  asOf: dateField("Status date").optional(),
});

const columns = ["title", "ownerEmail", "startDate", "dueDate", "budgetAmount", "status", "milestone"] as const;
const headers = {
  title: ["title"],
  ownerEmail: ["owner email", "owner"],
  startDate: ["start", "start date"],
  dueDate: ["end", "end date", "due date"],
  budgetAmount: ["budget", "budget amount"],
  status: ["status"],
  milestone: ["milestone", "milestone title", "milestone id"],
} satisfies Record<(typeof columns)[number], string[]>;

function statusName(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const status = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  return status === "DONE" ? "COMPLETED" : status;
}

const rawRowSchema = z.object({
  title: requiredText("Title", 200),
  ownerEmail: z.string().trim().toLowerCase().pipe(z.email()),
  startDate: z.iso.date("Start must be YYYY-MM-DD or an Excel date."),
  dueDate: z.iso.date("End must be YYYY-MM-DD or an Excel date."),
  budgetAmount: z.string("Budget is required.").trim().min(1, "Budget is required."),
  status: z.preprocess(statusName, z.enum(ACTIVITY_STATES, "Use Not started, In progress, Blocked, or Completed.")),
  milestone: requiredText("Milestone", 200),
});

export const linkedLineItem = lineItemSchema.safeExtend({
  status: z.enum(ACTIVITY_STATES),
  milestoneId: idSchema,
});

function headerName(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ") : "";
}

function cellInput(value: ExcelJS.CellValue, column: (typeof columns)[number]): unknown {
  if (value instanceof Date && Number.isFinite(value.getTime()) && (column === "startDate" || column === "dueDate")) return toDateOnly(value);
  if (typeof value === "number" && column === "budgetAmount") return String(value);
  return typeof value === "string" ? value.trim() : value;
}

export function lineItemErrors(error: z.ZodError): Record<string, string> {
  return Object.fromEntries(error.issues.map((issue) => [String(issue.path[0] ?? "row"), issue.message]));
}

async function loadSheet(format: "csv" | "xlsx", file: Buffer): Promise<ExcelJS.Worksheet> {
  try {
    const workbook = new ExcelJS.Workbook();
    if (format === "csv") return await workbook.csv.read(Readable.from(file), { map: (value: string) => value });
    await workbook.xlsx.read(Readable.from([file]));
    const sheet = workbook.worksheets[0];
    if (sheet) return sheet;
  } catch {
    throw new ApiError(400, "invalid_input", "This file could not be read. Check its format.");
  }
  throw new ApiError(400, "invalid_input", "The workbook has no worksheets.");
}

export async function readLineItemFile(format: "csv" | "xlsx", file: Buffer) {
  const sheet = await loadSheet(format, file);
  const headerIndexes = new Map<(typeof columns)[number], number>();
  sheet.getRow(1).eachCell((cell, index) => {
    const column = columns.find((key) => headers[key].includes(headerName(cell.value)));
    if (!column) return;
    if (headerIndexes.has(column)) throw new ApiError(400, "invalid_input", `Duplicate column: ${headers[column][0]}.`);
    headerIndexes.set(column, index);
  });
  const missing = columns.filter((column) => !headerIndexes.has(column)).map((column) => headers[column][0]);
  if (missing.length) throw new ApiError(400, "invalid_input", `Missing columns: ${missing.join(", ")}.`);

  const rows: { row: number; parsed: ReturnType<typeof rawRowSchema.safeParse> }[] = [];
  sheet.eachRow((source, row) => {
    if (row === 1) return;
    const values = columns.map((column) => [column, cellInput(source.getCell(headerIndexes.get(column)!).value, column)] as const);
    if (values.every(([, value]) => value === null || value === "")) return;
    if (rows.length >= MAX_ROWS) throw new ApiError(400, "invalid_input", `Import at most ${MAX_ROWS} line items at a time.`);
    rows.push({ row, parsed: rawRowSchema.safeParse(Object.fromEntries(values)) });
  });
  if (!rows.length) throw new ApiError(400, "invalid_input", "The file has no line items.");
  return rows;
}
