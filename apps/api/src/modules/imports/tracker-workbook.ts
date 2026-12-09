import ExcelJS from "exceljs";
import {
  WORKBOOK_MAX_BYTES, type WorkbookLineItemRow, type WorkbookPerson, type WorkbookProblem,
  type WorkbookProjectRow, type WorkbookVertical,
} from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { canonicalState, clean, decodeMonthCell, isBlank, splitPeople } from "../../../prisma/seed-excel/parse";
import { cellText, scalar } from "../../../prisma/seed-excel/workbook";
import { workbookDay, workbookFinancialYear, workbookPeriod } from "./workbook-dates";

const verticals: [WorkbookVertical, RegExp][] = [
  ["Education", /^(?:edu|education)$/i],
  ["Health", /^health(?:care)?$/i],
  ["DEI/HIC", /^dei\s*[/& -]?\s*hic$/i],
  ["Disaster Relief", /^(?:dr|disaster relief(?: & rehabilitation)?)$/i],
  ["Environment", /^(?:env|environment)$/i],
  ["Skills", /^(?:skills|skilling)$/i],
];

const projectStatuses: Record<string, NonNullable<WorkbookProjectRow["status"]>> = {
  draft: "DRAFT",
  planned: "DRAFT",
  upcoming: "DRAFT",
  "not started": "DRAFT",
  "yet to start": "DRAFT",
  active: "ACTIVE",
  ongoing: "ACTIVE",
  "on going": "ACTIVE",
  "in progress": "ACTIVE",
  running: "ACTIVE",
  "on hold": "ON_HOLD",
  paused: "ON_HOLD",
  delayed: "ON_HOLD",
  completed: "COMPLETED",
  complete: "COMPLETED",
  closed: "COMPLETED",
};

const lineStatuses: [RegExp, NonNullable<WorkbookLineItemRow["status"]>][] = [
  [/\b(?:not (?:yet )?started|yet to (?:start|begin)|didn['’]?t start|has not started|planned|upcoming)\b/i, "NOT_STARTED"],
  [/\b(?:not complete[d]?|didn['’]?t (?:end|finish|complete)|blocked|overdue|behind|on hold|delayed)\b/i, "BLOCKED"],
  [/\b(?:completed?|finished|done|closed)\b/i, "COMPLETED"],
  [/\b(?:active|in progress|ongoing|on going|started|on track|wip)\b/i, "IN_PROGRESS"],
];

export function workbookNameKey(value: string): string {
  return clean(value.normalize("NFKC")).toLowerCase();
}

function statusKey(value: string): string {
  return workbookNameKey(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

const unknownStatus = "Use a recognised status or leave the cell blank.";
const contacts = /[\p{L}\d.!#$%&'*+/=?^_`{|}~-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+|(?<!\d)(?:\+?91[ .()-]*)?(?:\d[ .()-]*){9}\d(?!\d)/gu;

type TrackerHeader = { col: number; label: string; month: string | null };

class TrackerRow {
  constructor(
    private readonly row: ExcelJS.Row,
    private readonly headers: TrackerHeader[],
    readonly date1904: boolean,
  ) {}

  readonly problems: WorkbookProblem[] = [];

  problem(field: string, message: string, severity: WorkbookProblem["severity"] = "error") {
    this.problems.push({ field, message, severity });
  }

  cell(pattern: RegExp): ExcelJS.CellValue {
    const index = this.headers.find(({ label }) => pattern.test(label))?.col;
    return index ? this.row.getCell(index).value : null;
  }

  text(pattern: RegExp, field: string, max = 200): string {
    return this.safeText(this.cell(pattern), field, max);
  }

  private safeText(value: ExcelJS.CellValue, field: string, max: number): string {
    const raw = cellText(value);
    if (isBlank(raw)) return "";
    const safe = raw.replace(contacts, "");
    if (safe !== raw) this.problem(field, "Contact details were removed.", "warning");
    if (safe.length > max) this.problem(field, `Shorten this cell to ${max} characters or fewer.`);
    return clean(safe.slice(0, max));
  }

  day(pattern: RegExp, field: string, edge: "start" | "end") {
    const cell = this.cell(pattern);
    if (isBlank(cellText(cell))) return null;
    const value = scalar(cell);
    const date = typeof value === "boolean" ? null : workbookDay(value, edge, this.date1904);
    if (!date) this.problem(field, "Enter a valid Excel date or a date such as 15 Apr 2025.");
    return date;
  }

  people(dashboard: boolean): WorkbookPerson[] {
    const columns: [WorkbookPerson["field"], RegExp][] = [["Project lead", /^(?:project lead|lead|project manager)(?: name)?$/]];
    if (dashboard) columns.push(
      ["Vertical lead", /^vertical lead/],
      ["Partnership manager", /^partnerships? (?:manager|poc)/],
      ["Finance POC", /^finance/],
    );
    const names = columns.flatMap(([field, pattern]) =>
      splitPeople(this.text(pattern, field)).map((name) => ({ field, name, matchedName: null })),
    );
    const lead = this.cell(/^(?:project lead |lead )(?:e mail|email)(?: address)?$/);
    const embedded = cellText(this.cell(columns[0]![1])).match(/[^\s<>;,]+@[^\s<>;,]+/g) ?? [];
    if (dashboard) {
      if (![cellText(lead), ...embedded].some((value) => z.email().safeParse(value).success)) {
        this.problem("Project lead email", "Add the project lead’s email to the workbook. Staff are matched by name.", "warning");
      }
    }
    return names;
  }

  identity() {
    const donor = this.text(/^donor(?:\b|$)|^csr partner$/, "Donor");
    const project = this.text(/^project(?: name| title)?$|^name of (?:the )?project$/, "Project")
      || this.text(/^program(?:me)?(?: name)?$/, "Project");
    const site = this.text(/^(?:site|school|hospital|village|centre|center|location)(?: name)?$|^project location|^name location/, "Site");
    if (!donor) this.problem("Donor", "Enter a donor.");
    if (!project) this.problem("Project", "Enter a project name.");
    return { donor, project, site };
  }

  updates() {
    return this.headers.flatMap(({ col, label, month }) => {
      if (!month) return [];
      const update = this.safeText(this.row.getCell(col).value, label || month.slice(0, 7), 2000);
      return update ? [{ date: month, text: update }] : [];
    });
  }
}

function dashboardRow(row: TrackerRow) {
  const identity = row.identity();
  const mouDuration = row.text(/^mou (?:duration|period)|^agreement (?:period|duration)/, "MoU duration") || null;
  const financialYear = row.text(/financial year|^fy$/, "Financial year") || null;
  const period = mouDuration ? workbookPeriod(mouDuration) : null;
  const fy = financialYear ? workbookFinancialYear(financialYear) : null;
  const durationOnly = !!mouDuration && /^(?:\d+|one|two|three|four|five|six|twelve)\s*(?:months?|years?)$/i.test(mouDuration);
  if (mouDuration && !period && !durationOnly) {
    row.problem("MoU duration", "Enter a date range such as April 2025 - March 2026 or a duration such as 12 months.");
  }
  if (financialYear && !fy) row.problem("Financial year", "Enter a financial year such as 2025-26.");
  const dates = period ?? fy;
  if (!dates && (!mouDuration || durationOnly)) row.problem("MoU duration", "Add a date range or financial year.");
  if (dates && dates.startDate > dates.endDate) row.problem("MoU duration", "The start date is after the end date.");

  const statusText = row.text(/^status$|^project status$/, "Status");
  const status = statusText ? (Object.hasOwn(projectStatuses, statusKey(statusText)) ? projectStatuses[statusKey(statusText)]! : null) : "DRAFT";
  if (!status) row.problem("Status", unknownStatus);
  const stateText = row.text(/^state(?: name)?$/, "State");
  const state = canonicalState(stateText);
  if (state && stateText !== state) row.problem("State", `Spelling normalised to ${state}.`, "warning");
  const beneficiaryText = cellText(row.cell(/^(?:(?:no of|number of|total) )?(?:direct )?bene?ficiaries(?: count)?$|^(?:no of|number of|total) (?:direct )?students$|^(?:no of )?benific/));
  const digits = beneficiaryText.replace(/[,\s]/g, "");
  const beneficiaries = /^\d+$/.test(digits) && Number.isSafeInteger(Number(digits)) ? Number(digits) : null;
  if (beneficiaries === null && !isBlank(beneficiaryText)) {
    row.problem("Beneficiaries", "Use a whole-number count without personal beneficiary information.");
  }
  return {
    ...identity, mouDuration, status, state, district: row.text(/^district(?: name)?$/, "District") || null,
    startDate: dates?.startDate ?? null, endDate: dates?.endDate ?? null, people: row.people(true),
    details: {
      program: row.text(/^program(?:me)?(?: name)?$/, "Program") || null,
      beneficiaries, financialYear,
      type: row.text(/^type(?: of project)?$|^project type$/, "Type") || null,
      mouChecked: row.text(/^mou checked|checked as per/, "MoU checked") || null,
      renewalStatus: row.text(/^renewal status/, "Renewal status") || null,
      remarks: row.text(/^remarks?$/, "Remarks", 2000) || null,
    },
    problems: row.problems,
  } satisfies Omit<WorkbookProjectRow, "vertical" | "sheet" | "row">;
}

function detailedRow(row: TrackerRow) {
  const identity = row.identity();
  const title = row.text(/^line items?(?! (?:rag )?status)\b|^activity(?: title)?$/, "Line item");
  if (!title) row.problem("Line item", "Enter a line item title.");
  const startDate = row.day(/^(?:start|start date|planned start)/, "Start date", "start");
  const endDate = row.day(/^(?:end|end date|due date|planned end)/, "End date", "end");
  if (startDate && endDate && startDate > endDate) row.problem("End date", "The start date is after the end date.");
  const status = row.text(/^status as on today$|^status$/, "Status");
  const lineStatus = row.text(/^line item (?:rag )?status$/, "Line item status");
  const mapped = status || lineStatus ? lineStatuses.find(([pattern]) => pattern.test(status || lineStatus))?.[1] ?? null : null;
  if ((status || lineStatus) && !mapped) row.problem("Status", unknownStatus);
  if (status && lineStatus && !lineStatuses.some(([pattern]) => pattern.test(lineStatus))) row.problem("Line item status", unknownStatus);
  return {
    ...identity, title, startDate, endDate, status: mapped, people: row.people(false), monthUpdates: row.updates(),
    details: {
      statusText: lineStatus || status || null,
      rag: row.text(/^rag(?: status)?$/, "RAG") || null,
      reason: row.text(/^reason/, "Reason", 2000) || null,
    },
    problems: row.problems,
  } satisfies Omit<WorkbookLineItemRow, "vertical" | "sheet" | "row">;
}

function headerMonth(value: ExcelJS.CellValue, date1904: boolean): string | null {
  const plain = scalar(value);
  if (plain instanceof Date) {
    const encoded = decodeMonthCell(plain);
    if (encoded) return `${encoded.year}-${String(encoded.month0 + 1).padStart(2, "0")}-01`;
  }
  if (typeof plain === "number" || typeof plain === "boolean") return null;
  const date = workbookDay(plain, "start", date1904);
  return date ? `${date.slice(0, 7)}-01` : null;
}

type TrackerWorkbook = { projects: WorkbookProjectRow[]; lineItems: WorkbookLineItemRow[] };

export async function readTrackerWorkbook(bytes: Buffer): Promise<TrackerWorkbook> {
  if (bytes.length > WORKBOOK_MAX_BYTES) throw new ApiError(413, "payload_too_large", "Choose a workbook no larger than 7 MB.");
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(bytes as unknown as Parameters<typeof book.xlsx.load>[0]);
  } catch {
    throw new ApiError(400, "invalid_input", "This workbook could not be opened. Save it as .xlsx and try again.");
  }
  const result: TrackerWorkbook = { projects: [], lineItems: [] };
  for (const sheet of book.worksheets) {
    const tab = /^(.+?)\s*[-–—]\s*(dashboard|detailed projects)$/i.exec(clean(sheet.name));
    const vertical = tab ? verticals.find(([, pattern]) => pattern.test(tab[1]!))?.[0] : undefined;
    if (!tab || !vertical) continue;
    if (sheet.rowCount > 5000 || sheet.columnCount > 150) {
      throw new ApiError(413, "payload_too_large", "Use at most 5,000 rows and 150 columns on each tracker tab.");
    }
    const dashboard = /^dashboard$/i.test(tab[2]!);
    const date1904 = book.properties.date1904 === true;
    let headers: TrackerHeader[] | undefined;
    sheet.eachRow((row, number) => {
      if (!headers) {
        if (number > 15) return;
        const candidate: TrackerHeader[] = [];
        row.eachCell((cell, col) => candidate.push({
          col,
          label: workbookNameKey(cellText(cell.value)).replace(/[^\p{L}\p{N}]+/gu, " ").trim(),
          month: dashboard ? null : headerMonth(cell.value, date1904),
        }));
        if (candidate.some(({ label }) => /^donor\b|^csr partner$/.test(label))
          && candidate.some(({ label }) => /^project(?: name| title)?$|^program(?:me)?(?: name)?$|^name of (?:the )?project$/.test(label))) {
          headers = candidate;
        }
        return;
      }
      let populated = false;
      row.eachCell((cell, col) => {
        const header = headers?.find((entry) => entry.col === col);
        if (header && (header.month || !/^(?:s no|sr no|serial no|sl no|no|number|index)$/.test(header.label))
          && !isBlank(cellText(cell.value))) populated = true;
      });
      if (!populated) return;
      const source = { sheet: sheet.name, row: number, vertical };
      const data = new TrackerRow(row, headers, date1904);
      if (dashboard) result.projects.push({ ...source, ...dashboardRow(data) });
      else result.lineItems.push({ ...source, ...detailedRow(data) });
    });
    if (!headers && sheet.actualRowCount) {
      throw new ApiError(400, "invalid_input", `Add donor and project headers to “${sheet.name}”.`);
    }
  }
  if (!result.projects.length) {
    throw new ApiError(400, "invalid_input", "Add at least one project row to a supported vertical Dashboard tab.");
  }
  return result;
}
