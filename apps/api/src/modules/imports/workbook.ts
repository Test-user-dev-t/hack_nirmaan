import ExcelJS from "exceljs";
import { ApiError } from "@/http/errors";

export interface ParsedWorkbook {
  headers: string[];
  rows: { rowNumber: number; cells: string[] }[];
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value).trim();
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    const cell = value as Record<string, unknown>;
    if (Array.isArray(cell.richText)) return cell.richText.map((part) => typeof part === "object" && part && "text" in part ? String((part as { text: unknown }).text) : "").join("").trim();
    if (typeof cell.text === "string") return cell.text.trim();
    if ("result" in cell) return cellText(cell.result);
  }
  return "";
}

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const value = source.replace(/^\uFEFF/, "");
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]!;
    if (quoted) {
      if (char === '"' && value[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && value[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((entry) => entry !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some((entry) => entry !== "")) rows.push(row);
  if (quoted) throw new ApiError(400, "invalid_input", "The CSV file has an unclosed quoted cell.");
  return rows;
}

export async function readImportWorkbook(fileName: string, bytes: Buffer): Promise<ParsedWorkbook> {
  if (!bytes.length) throw new ApiError(400, "invalid_input", "Choose a non-empty spreadsheet file.");
  if (bytes.length > 8 * 1024 * 1024) throw new ApiError(413, "payload_too_large", "Spreadsheet files must be 8 MB or smaller.");
  const extension = fileName.toLowerCase().split(".").at(-1);
  let rows: string[][];
  const excelRowNumbers: number[] = [];
  if (extension === "csv") {
    rows = parseCsv(bytes.toString("utf8"));
  } else if (extension === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    } catch {
      throw new ApiError(400, "invalid_input", "This Excel file could not be opened. Save it as .xlsx or .csv and try again.");
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new ApiError(400, "invalid_input", "The workbook does not contain a worksheet.");
    if (sheet.rowCount > 2001 || sheet.columnCount > 100) {
      throw new ApiError(413, "payload_too_large", "Import one worksheet with up to 2,000 rows and 100 columns at a time.");
    }
    rows = [];
    sheet.eachRow({ includeEmpty: false }, (excelRow) => {
      const cells: string[] = [];
      excelRow.eachCell({ includeEmpty: true }, (cell, column) => { cells[column - 1] = cellText(cell.value); });
      rows.push(cells.map((entry) => entry ?? ""));
      excelRowNumbers.push(excelRow.number);
    });
  } else {
    throw new ApiError(400, "invalid_input", "Upload an .xlsx or .csv spreadsheet.");
  }

  if (rows.length < 2) throw new ApiError(400, "invalid_input", "The spreadsheet needs a header row and at least one data row.");
  if (rows.length > 2001 || Math.max(...rows.map((row) => row.length)) > 100) {
    throw new ApiError(413, "payload_too_large", "Import one worksheet with up to 2,000 rows and 100 columns at a time.");
  }
  const rawHeaders = rows[0]!.map((header, index) => header || `Column ${index + 1}`);
  const seen = new Set<string>();
  const headers = rawHeaders.map((header) => {
    const key = header.toLowerCase();
    if (seen.has(key)) throw new ApiError(400, "invalid_input", `The header "${header}" appears more than once. Rename duplicate columns first.`);
    seen.add(key);
    return header;
  });
  const dataRows = rows.slice(1).map((cells, index) => ({
    rowNumber: excelRowNumbers[index + 1] ?? index + 2,
    cells: headers.map((_header, column) => cells[column] ?? ""),
  })).filter((row) => row.cells.some((cell) => cell.trim() !== ""));
  if (!dataRows.length) throw new ApiError(400, "invalid_input", "The spreadsheet has no data rows.");
  return { headers, rows: dataRows };
}
