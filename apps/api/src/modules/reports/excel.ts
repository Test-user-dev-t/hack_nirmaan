import ExcelJS from "exceljs";
import { formatDate, reportTables, type ReportData, type ReportMeta, type ReportTableOptions } from "@nirman/shared";

const FORMATS = { number: "#,##0.####", money: "#,##0.00", percent: "0.0\"%\"" } as const;

/** The same tables as the PDF, one sheet each, with numbers as real numbers. */
export async function buildReportWorkbook(data: ReportData, meta: ReportMeta, options: ReportTableOptions = {}): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = "Nirmaan";
  book.created = new Date(meta.generatedAt);

  const summary = book.addWorksheet("Summary");
  summary.columns = [{ width: 32 }, { width: 60 }];
  summary.addRows([
    ["Progress report"],
    ["Project", `${data.project.code} - ${data.project.name}`],
    ["Reporting period", `${formatDate(data.period.start)} to ${formatDate(data.period.end)}`],
    ["Report version", meta.versionNo === null ? "Preview" : meta.versionNo],
    ["Generated", `${formatDate(meta.generatedAt)}${meta.generatedByName ? ` by ${meta.generatedByName}` : ""}`],
    ["Approved updates in the period", data.approvedSubmissions],
    ["Data", "Approved data only. Figures are totals; no personal data is included."],
  ]);
  summary.getRow(1).font = { bold: true, size: 14 };

  for (const table of reportTables(data, options)) {
    const sheet = book.addWorksheet(table.title.split(/[(:]/)[0]!.trim().slice(0, 31));
    sheet.columns = table.columns.map((header, i) => ({ header, width: Math.max(12, (table.widths[i] ?? 1) * 10) }));
    sheet.getRow(1).font = { bold: true };
    for (const row of table.rows) {
      const added = sheet.addRow(row.map((cell) => (typeof cell === "string" ? cell : Number(cell.number))));
      row.forEach((cell, i) => {
        if (typeof cell !== "string") added.getCell(i + 1).numFmt = FORMATS[cell.format];
      });
    }
    if (table.rows.length === 0) sheet.addRow([table.empty]);
  }

  const photos = book.addWorksheet("Photos");
  photos.columns = [{ header: "Photo (shared with consent)", width: 50 }];
  photos.getRow(1).font = { bold: true };
  for (const photo of data.photos) photos.addRow([photo.fileName]);

  return Buffer.from(await book.xlsx.writeBuffer());
}
