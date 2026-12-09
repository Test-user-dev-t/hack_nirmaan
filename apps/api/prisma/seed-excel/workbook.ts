/**
 * Reads Nirmaan's tracker workbook into plain typed rows. It knows where each column is by its
 * header text, not its position, because every vertical's sheet orders its columns differently.
 */
import ExcelJS from "exceljs";
import { clean, decodeMonthCell, isBlank, splitPeople } from "./parse";

export type VerticalKey = "education" | "skills" | "health" | "environment" | "rural" | "disaster" | "community";

export interface Vertical {
  key: VerticalKey;
  /** The programme name, as on the tracker's master dashboard. */
  name: string;
  code: string;
  dashboard: string;
  detailed: string;
  /** What one place of work is called in this vertical. */
  siteLabel: string;
  /** Who the beneficiary count counts. */
  unit: string;
  /** How the "Reports Status" sheet names the vertical. */
  reportsLabel: RegExp;
}

export const VERTICALS: readonly Vertical[] = [
  { key: "education", name: "Holistic Education", code: "EDU", dashboard: "Edu - Dashboard", detailed: "Edu - Detailed Projects", siteLabel: "School", unit: "students", reportsLabel: /^edu/i },
  { key: "skills", name: "Economic Empowerment", code: "SKL", dashboard: "Skills - Dashboard", detailed: "Skills - Detailed Projects", siteLabel: "Skill centre", unit: "people", reportsLabel: /^skill/i },
  { key: "health", name: "Health & Wellbeing", code: "HLT", dashboard: "Health - Dashboard", detailed: "Health - Detailed Projects", siteLabel: "Location", unit: "people", reportsLabel: /^health/i },
  { key: "environment", name: "Environment & Sustainability", code: "ENV", dashboard: "Environment - Dashboard", detailed: "Environment - Detailed Projects", siteLabel: "Location", unit: "people", reportsLabel: /^env/i },
  { key: "rural", name: "Rural Development", code: "RUR", dashboard: "Rural Devt - Dashboard", detailed: "Rural Devt - Detailed Projects", siteLabel: "Village", unit: "people", reportsLabel: /^rural/i },
  { key: "disaster", name: "Disaster Relief & Rehabilitation", code: "DRR", dashboard: "DR - Dashboard", detailed: "DR - Detailed Projects", siteLabel: "Location", unit: "people", reportsLabel: /^dr$|disaster/i },
  { key: "community", name: "Community Development", code: "CMD", dashboard: "DEIHIC - Dashboard", detailed: "DEIHIC - Detailed Projects", siteLabel: "Location", unit: "people", reportsLabel: /dei|hic|community/i },
];

type Scalar = string | number | boolean | Date | null;

/** The plain value of a cell: formulas give their result, rich text its words, errors nothing. */
export function scalar(value: ExcelJS.CellValue): Scalar {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("error" in value) return null;
  if ("result" in value) return value.result === undefined ? null : scalar(value.result);
  if ("text" in value) {
    const text: unknown = value.text;
    if (typeof text === "string") return text;
    if (text && typeof text === "object" && "richText" in text && Array.isArray(text.richText)) {
      return (text.richText as { text: string }[]).map((part) => part.text).join("");
    }
  }
  return null;
}

export function cellText(value: ExcelJS.CellValue): string {
  const plain = scalar(value);
  if (plain === null) return "";
  if (plain instanceof Date) return plain.toISOString().slice(0, 10);
  return clean(String(plain));
}

export function cellNumber(value: ExcelJS.CellValue): number | null {
  const plain = scalar(value);
  if (typeof plain === "number") return Number.isFinite(plain) ? plain : null;
  if (typeof plain === "string") {
    const digits = plain.replace(/[,\s]/g, "");
    return /^\d+(\.\d+)?$/.test(digits) ? Number(digits) : null;
  }
  return null;
}

function cellDateOrText(value: ExcelJS.CellValue): Date | string | null {
  const plain = scalar(value);
  if (plain instanceof Date) return plain;
  const text = plain === null ? "" : clean(String(plain));
  return isBlank(text) ? null : text;
}

interface Header {
  col: number;
  text: string;
  value: Scalar;
}

function headers(sheet: ExcelJS.Worksheet, rowNumber: number): Header[] {
  const row = sheet.getRow(rowNumber);
  const list: Header[] = [];
  for (let col = 1; col <= sheet.actualColumnCount; col += 1) {
    const value = scalar(row.getCell(col).value);
    list.push({ col, value, text: value instanceof Date ? "" : clean(String(value ?? "")) });
  }
  return list;
}

/** The column whose header matches the first pattern that matches anything. 0 when none does. */
function find(list: readonly Header[], patterns: readonly RegExp[], which: "first" | "last" = "first"): number {
  for (const pattern of patterns) {
    const hits = list.filter((header) => pattern.test(header.text));
    if (hits.length) return (which === "first" ? hits[0] : hits[hits.length - 1])!.col;
  }
  return 0;
}

function textAt(row: ExcelJS.Row, col: number): string {
  return col ? cellText(row.getCell(col).value) : "";
}

function peopleAt(row: ExcelJS.Row, col: number): string[] {
  return col ? splitPeople(cellText(row.getCell(col).value)) : [];
}

export interface DashboardRow {
  sheet: string;
  rowNumber: number;
  vertical: VerticalKey;
  donor: string;
  project: string;
  site: string;
  district: string;
  state: string;
  beneficiaries: number | null;
  projectLeads: string[];
  verticalLeads: string[];
  partnershipManagers: string[];
  financeContacts: string[];
  centreManagers: string[];
  financialYear: string;
  agreementPeriod: string;
  /** Set when the agreement-period cell held a date rather than text. */
  agreementPeriodDate: Date | null;
  type: string;
  status: string;
  agreementCheck: string;
  renewalStatus: string;
  remarks: string;
  /** Free-text columns some sheets add, such as "HR Comments - 23rd Feb". */
  otherNotes: { label: string; text: string }[];
}

export interface MonthNote {
  year: number;
  month0: number;
  text: string;
}

export interface DetailedRow {
  sheet: string;
  rowNumber: number;
  vertical: VerticalKey;
  donor: string;
  project: string;
  site: string;
  district: string;
  state: string;
  projectLeads: string[];
  rag: string;
  reason: string;
  lineItem: string;
  primaryStatus: string;
  secondaryStatus: string;
  start: Date | string | null;
  end: Date | string | null;
  months: MonthNote[];
}

export interface SkillsMonth {
  year: number;
  month0: number;
  trainingTarget: number | null;
  trainingAchieved: number | null;
  placementTarget: number | null;
  placementAchieved: number | null;
}

export interface SkillsRow {
  sheet: string;
  rowNumber: number;
  donor: string;
  project: string;
  site: string;
  district: string;
  state: string;
  projectLeads: string[];
  centreManagers: string[];
  rag: string;
  trainingTarget: number | null;
  placementTarget: number | null;
  months: SkillsMonth[];
  /** Quarter totals (1 = April to June), used where the monthly "achieved" cells are empty. */
  quarters: { quarter: number; trainingAchieved: number | null; placementAchieved: number | null }[];
}

export type ReportPeriod =
  | { kind: "month"; month0: number }
  | { kind: "quarter"; quarter: number }
  | { kind: "annual" };

export interface ReportRow {
  rowNumber: number;
  verticalLabel: string;
  donor: string;
  project: string;
  site: string;
  remarks: string;
  cells: { period: ReportPeriod; header: string; text: string }[];
}

export interface Tracker {
  dashboards: DashboardRow[];
  detailed: DetailedRow[];
  skills: SkillsRow[];
  reports: ReportRow[];
  /** Rows the importer has no table for, counted so the summary can say what was left out. */
  skipped: { sheet: string; rows: number }[];
}

function readDashboard(sheet: ExcelJS.Worksheet, vertical: Vertical): DashboardRow[] {
  const head = headers(sheet, 1);
  const col = {
    donor: find(head, [/^donor/i]),
    project: find(head, [/^project name/i, /^program/i]),
    site: find(head, [/^school name/i, /hospital name/i, /^project location/i, /location/i]),
    district: find(head, [/^district/i]),
    state: find(head, [/^state/i]),
    beneficiaries: find(head, [/benific|benefic/i, /no\.? of students/i]),
    projectLead: find(head, [/^project lead/i]),
    verticalLead: find(head, [/^vertical lead/i]),
    partnership: find(head, [/^partnership manager/i]),
    finance: find(head, [/finance/i]),
    centreManager: find(head, [/^cent(er|re) manager/i]),
    financialYear: find(head, [/started financial/i]),
    agreement: find(head, [/mou duration/i]),
    type: find(head, [/^type/i]),
    status: find(head, [/^status$/i]),
    agreementCheck: find(head, [/checked as per/i]),
    renewal: find(head, [/renewal status/i]),
    remarks: find(head, [/^remarks/i]),
  };
  const known = new Set(Object.values(col));
  const extra = head.filter((h) => h.col > col.remarks && col.remarks > 0 && !known.has(h.col));

  const rows: DashboardRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const donor = textAt(row, col.donor);
    const project = textAt(row, col.project);
    if (isBlank(donor) && isBlank(project)) return;
    const agreementCell = col.agreement ? scalar(row.getCell(col.agreement).value) : null;
    rows.push({
      sheet: sheet.name,
      rowNumber,
      vertical: vertical.key,
      donor,
      project,
      site: textAt(row, col.site),
      district: textAt(row, col.district),
      state: textAt(row, col.state),
      beneficiaries: col.beneficiaries ? cellNumber(row.getCell(col.beneficiaries).value) : null,
      projectLeads: peopleAt(row, col.projectLead),
      verticalLeads: peopleAt(row, col.verticalLead),
      partnershipManagers: peopleAt(row, col.partnership),
      financeContacts: peopleAt(row, col.finance),
      centreManagers: peopleAt(row, col.centreManager),
      financialYear: textAt(row, col.financialYear),
      agreementPeriod: agreementCell instanceof Date ? "" : textAt(row, col.agreement),
      agreementPeriodDate: agreementCell instanceof Date ? agreementCell : null,
      type: textAt(row, col.type),
      status: textAt(row, col.status),
      agreementCheck: textAt(row, col.agreementCheck),
      renewalStatus: textAt(row, col.renewal),
      remarks: textAt(row, col.remarks),
      otherNotes: extra
        .map((h) => ({
          label: h.value instanceof Date ? `Status on ${h.value.toISOString().slice(0, 10)}` : h.text,
          text: textAt(row, h.col),
        }))
        .filter((note) => !isBlank(note.text)),
    });
  });
  return rows;
}

function monthColumns(head: readonly Header[]): { col: number; year: number; month0: number }[] {
  const list: { col: number; year: number; month0: number }[] = [];
  for (const h of head) {
    if (!(h.value instanceof Date)) continue;
    const month = decodeMonthCell(h.value);
    if (month) list.push({ col: h.col, ...month });
  }
  return list;
}

function readDetailed(sheet: ExcelJS.Worksheet, vertical: Vertical): DetailedRow[] {
  const head = headers(sheet, 1);
  const statusCols = head.filter((h) => /^status$/i.test(h.text) || /^line item rag status$/i.test(h.text));
  const col = {
    donor: find(head, [/^donor/i]),
    project: find(head, [/^project name/i]),
    site: find(head, [/^school name/i, /hospital name/i, /^location name/i, /^name\/location/i, /^village name/i, /^project location/i]),
    district: find(head, [/^district/i, /^location$/i]),
    state: find(head, [/^state/i]),
    projectLead: find(head, [/^project lead/i]),
    rag: find(head, [/^rag status/i]),
    reason: find(head, [/^reason/i]),
    lineItem: find(head, [/line items/i]),
    today: find(head, [/^status as on today/i]),
    start: find(head, [/start date/i]),
    end: find(head, [/end date/i]),
  };
  const months = monthColumns(head);
  const rows: DetailedRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const lineItem = textAt(row, col.lineItem);
    const donor = textAt(row, col.donor);
    if (isBlank(lineItem) || isBlank(donor)) return;
    const today = textAt(row, col.today);
    rows.push({
      sheet: sheet.name,
      rowNumber,
      vertical: vertical.key,
      donor,
      project: textAt(row, col.project),
      site: textAt(row, col.site),
      district: textAt(row, col.district),
      state: textAt(row, col.state),
      projectLeads: peopleAt(row, col.projectLead),
      rag: textAt(row, col.rag),
      reason: textAt(row, col.reason),
      lineItem,
      primaryStatus: !isBlank(today) ? today : textAt(row, statusCols[statusCols.length - 1]?.col ?? 0),
      secondaryStatus: textAt(row, statusCols[0]?.col ?? 0),
      start: col.start ? cellDateOrText(row.getCell(col.start).value) : null,
      end: col.end ? cellDateOrText(row.getCell(col.end).value) : null,
      months: months
        .map((m) => ({ year: m.year, month0: m.month0, text: textAt(row, m.col) }))
        .filter((m) => !isBlank(m.text)),
    });
  });
  return rows;
}

/**
 * The Skills sheet has three header rows: the month (or quarter, or "FY Grand Total"), then
 * "Training" or "Placement", then "Target" or "Achieved". Data starts on row 4.
 */
function readSkills(sheet: ExcelJS.Worksheet): SkillsRow[] {
  const top = headers(sheet, 1);
  const middle = headers(sheet, 2);
  const head = headers(sheet, 3);
  const col = {
    donor: find(head, [/^donor/i]),
    project: find(head, [/^project name/i]),
    site: find(head, [/^location/i]),
    district: find(head, [/^district/i]),
    state: find(head, [/^state/i]),
    projectLead: find(head, [/^project lead/i]),
    centreManager: find(head, [/centre manag|center manag/i]),
    rag: find(head, [/^rag status/i]),
  };
  type Slot = { col: number; group: string; month: { year: number; month0: number } | null; quarter: number | null; metric: "training" | "placement"; measure: "target" | "achieved" };
  const slots: Slot[] = [];
  let group = "";
  let month: { year: number; month0: number } | null = null;
  let quarter: number | null = null;
  for (const h of top) {
    if (h.value instanceof Date) {
      month = decodeMonthCell(h.value);
      quarter = null;
      group = "month";
    } else if (/^q(\d)/i.test(h.text)) {
      quarter = Number(/^q(\d)/i.exec(h.text)![1]);
      month = null;
      group = "quarter";
    } else if (/grand total/i.test(h.text)) {
      group = "fy";
      month = null;
      quarter = null;
    }
    if (!group) continue;
    const metricText = middle.find((m) => m.col === h.col)?.text ?? "";
    const measureText = head.find((m) => m.col === h.col)?.text ?? "";
    const metric = /train/i.test(metricText) ? "training" : /place/i.test(metricText) ? "placement" : null;
    const measure = /target/i.test(measureText) ? "target" : /achiev/i.test(measureText) ? "achieved" : null;
    if (metric && measure) slots.push({ col: h.col, group, month, quarter, metric, measure });
  }

  const rows: SkillsRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= 3) return;
    const donor = textAt(row, col.donor);
    if (isBlank(donor)) return;
    const value = (slot: Slot) => cellNumber(row.getCell(slot.col).value);
    const fy = (metric: Slot["metric"]) => {
      const slot = slots.find((s) => s.group === "fy" && s.metric === metric && s.measure === "target");
      return slot ? value(slot) : null;
    };
    const byMonth = new Map<string, SkillsMonth>();
    const byQuarter = new Map<number, { quarter: number; trainingAchieved: number | null; placementAchieved: number | null }>();
    for (const slot of slots) {
      if (slot.group === "month" && slot.month) {
        const key = `${slot.month.year}-${slot.month.month0}`;
        const entry = byMonth.get(key) ?? { ...slot.month, trainingTarget: null, trainingAchieved: null, placementTarget: null, placementAchieved: null };
        const field = `${slot.metric}${slot.measure === "target" ? "Target" : "Achieved"}` as const;
        entry[field] = value(slot);
        byMonth.set(key, entry);
      } else if (slot.group === "quarter" && slot.quarter && slot.measure === "achieved") {
        const entry = byQuarter.get(slot.quarter) ?? { quarter: slot.quarter, trainingAchieved: null, placementAchieved: null };
        entry[slot.metric === "training" ? "trainingAchieved" : "placementAchieved"] = value(slot);
        byQuarter.set(slot.quarter, entry);
      }
    }
    rows.push({
      sheet: sheet.name,
      rowNumber,
      donor,
      project: textAt(row, col.project),
      site: textAt(row, col.site),
      district: textAt(row, col.district),
      state: textAt(row, col.state),
      projectLeads: peopleAt(row, col.projectLead),
      centreManagers: peopleAt(row, col.centreManager),
      rag: textAt(row, col.rag),
      trainingTarget: fy("training"),
      placementTarget: fy("placement"),
      months: [...byMonth.values()],
      quarters: [...byQuarter.values()],
    });
  });
  return rows;
}

const MONTH_WORDS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function reportPeriod(header: string): ReportPeriod | null {
  if (/annual/i.test(header)) return { kind: "annual" };
  const quarter = /\bq(\d)\b/i.exec(header);
  if (quarter) return { kind: "quarter", quarter: Number(quarter[1]) };
  const lower = header.toLowerCase();
  const month0 = MONTH_WORDS.findIndex((m) => lower.startsWith(m));
  return month0 >= 0 && /report|\bmr\b/i.test(header) ? { kind: "month", month0 } : null;
}

function readReports(sheet: ExcelJS.Worksheet): ReportRow[] {
  const head = headers(sheet, 1);
  const col = {
    vertical: find(head, [/^vertical$/i]),
    donor: find(head, [/^corporate/i, /^donor/i]),
    project: find(head, [/^project$/i, /^project name/i]),
    site: find(head, [/^location/i]),
    remarks: find(head, [/^remarks/i]),
  };
  const periods = head
    .map((h) => ({ col: h.col, header: h.text, period: reportPeriod(h.text) }))
    .filter((p): p is { col: number; header: string; period: ReportPeriod } => p.period !== null);
  const rows: ReportRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const donor = textAt(row, col.donor);
    if (isBlank(donor)) return;
    rows.push({
      rowNumber,
      verticalLabel: textAt(row, col.vertical),
      donor,
      project: textAt(row, col.project),
      site: textAt(row, col.site),
      remarks: textAt(row, col.remarks),
      cells: periods.map((p) => ({ period: p.period, header: p.header, text: textAt(row, p.col) })),
    });
  });
  return rows;
}

function countRows(sheet: ExcelJS.Worksheet | undefined, headerRows: number): number {
  if (!sheet) return 0;
  let count = 0;
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber > headerRows && row.actualCellCount > 2) count += 1;
  });
  return count;
}

export async function readTracker(path: string): Promise<Tracker> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path);
  const sheet = (name: string) => {
    const found = book.getWorksheet(name);
    if (!found) throw new Error(`The workbook has no sheet named "${name}".`);
    return found;
  };
  const dashboards: DashboardRow[] = [];
  const detailed: DetailedRow[] = [];
  for (const vertical of VERTICALS) {
    dashboards.push(...readDashboard(sheet(vertical.dashboard), vertical));
    if (vertical.key !== "skills") detailed.push(...readDetailed(sheet(vertical.detailed), vertical));
  }
  return {
    dashboards,
    detailed,
    skills: readSkills(sheet("Skills - Detailed Projects")),
    reports: readReports(sheet("Reports Status")),
    skipped: [
      { sheet: "Events", rows: countRows(book.getWorksheet("Events"), 1) },
      { sheet: "Volunteering", rows: countRows(book.getWorksheet("Volunteering"), 2) },
      { sheet: "Team tracker", rows: countRows(book.getWorksheet("Team tracker"), 1) },
    ],
  };
}
