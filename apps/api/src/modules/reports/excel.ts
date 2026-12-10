import ExcelJS from "exceljs";
import { formatDate, isSectionHidden, reportEdits, reportTables, type ReportData, type ReportMeta, type ReportTable, type ReportTableOptions } from "@nirman/shared";

const FORMATS = { number: "#,##0.####", money: "#,##0.00", percent: "0.0\"%\"" } as const;

export function addReportTable(book: ExcelJS.Workbook, name: string, table: ReportTable): void {
  const sheet = book.addWorksheet(name);
  sheet.columns = table.columns.map((header, i) => ({ header, width: Math.max(12, (table.widths[i] ?? 1) * 10) }));
  sheet.getRow(1).font = { bold: true };
  for (const row of table.rows) {
    const added = sheet.addRow(row.map((cell) => {
      if (typeof cell === "string") return cell;
      // Excel numbers have at most 15 significant digits. Retain large exact totals as text.
      return cell.number.replace(/[^0-9]/g, "").replace(/^0+|0+$/g, "").length > 15 ? cell.number : Number(cell.number);
    }));
    row.forEach((cell, i) => {
      if (typeof cell !== "string") added.getCell(i + 1).numFmt = FORMATS[cell.format];
    });
  }
  if (table.rows.length === 0) sheet.addRow([table.empty]);
}

/** The same tables as the PDF, one sheet each, with numbers as real numbers. */
export async function buildReportWorkbook(data: ReportData, meta: ReportMeta, options: ReportTableOptions = {}): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = "Nirmaan";
  book.created = new Date(meta.generatedAt);

  const summary = book.addWorksheet("Summary");
  summary.columns = [{ width: 32 }, { width: 60 }];
  const edits = reportEdits(data);
  summary.addRows([
    [edits.title ?? "Progress report"],
    ["Project", `${data.project.code} - ${data.project.name}`],
    ["Reporting period", `${formatDate(data.period.start)} to ${formatDate(data.period.end)}`],
    ["Report version", meta.versionNo === null ? "Preview" : meta.versionNo],
    ["Generated", `${formatDate(meta.generatedAt)}${meta.generatedByName ? ` by ${meta.generatedByName}` : ""}`],
    ["Approved updates in the period", data.approvedSubmissions],
    ["Data", "Approved data only. Figures are totals; no personal data is included."],
  ]);
  if (edits.summary) summary.addRow(["Summary", edits.summary]);
  if (edits.closing) summary.addRow(["Next steps", edits.closing]);
  summary.getColumn(2).alignment = { wrapText: true, vertical: "top" };
  summary.getRow(1).font = { bold: true, size: 14 };

  for (const table of reportTables(data, options)) {
    if (isSectionHidden(data, table.key)) continue;
    addReportTable(book, table.title.split(/[(:]/)[0]!.trim().slice(0, 31), table);
  }

  const comments = [
    ...Object.entries(edits.sectionNotes ?? {}).map(([key, note]) => [`Note: ${key}`, note]),
    ...Object.entries(edits.kpiComments ?? {}).map(([name, comment]) => [`KPI: ${name}`, comment]),
  ];
  if (comments.length) {
    const sheet = book.addWorksheet("Comments");
    sheet.columns = [{ header: "About", width: 32 }, { header: "Comment", width: 80 }];
    sheet.getRow(1).font = { bold: true };
    sheet.addRows(comments);
  }

  const photos = book.addWorksheet("Photos");
  photos.columns = [{ header: "Photo (shared with consent)", width: 50 }, { header: "Caption", width: 60 }];
  photos.getRow(1).font = { bold: true };
  for (const photo of data.photos) photos.addRow([photo.fileName, edits.photoCaptions?.[photo.evidenceId] ?? ""]);

  return Buffer.from(await book.xlsx.writeBuffer());
}
