import ExcelJS from "exceljs";
import { REPORT_GRID_COLUMNS, formatDate, type ReportStatusGrid } from "@nirman/shared";

const headers = ["Sl.no", "Vertical", "Corporate", "Project", "Location", "Vertical lead", "Partnerships Manager"];
const colors = { SENT: "FFE8F7EE", DUE: "FFFFF3DF", OVERDUE: "FFFDECEB", NOT_APPLICABLE: "FFF1F3F6" } as const;
const values = { SENT: "Yes", DUE: "No", OVERDUE: "No", NOT_APPLICABLE: "Not Applicable" } as const;
const monthNames = new Map([
  ["Apr", "April"], ["May", "May"], ["Jun", "June"], ["Jul", "July"], ["Aug", "August"], ["Sep", "September"],
  ["Oct", "October"], ["Nov", "November"], ["Dec", "December"], ["Jan", "January"], ["Feb", "February"], ["Mar", "March"],
]);

export async function reportStatusGridWorkbook(grid: ReportStatusGrid): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Reports Status", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 1 }],
  });
  const periodHeaders = REPORT_GRID_COLUMNS.map((column) => {
    const month = monthNames.get(column);
    return month ? `${month} Monthly Report` : `${column} Report`;
  });
  const heading = sheet.addRow([...headers, ...periodHeaders, "Remarks"]);
  heading.height = 32;
  heading.font = { bold: true, color: { argb: "FFFFFFFF" } };
  heading.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF003C7A" } };
  heading.alignment = { vertical: "middle", wrapText: true };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, grid.rows.length + 1), column: heading.cellCount } };
  sheet.columns.forEach((column, index) => {
    column.width = [8, 22, 28, 34, 26, 20, 24][index] ?? 19;
  });

  grid.rows.forEach((row, index) => {
    const line = sheet.addRow([
      index + 1, row.vertical?.name ?? "", row.partners.join(", "), row.projectName,
      row.locations.join(", "), "", row.partnershipManagers.map(({ name }) => name).join(", "),
      ...REPORT_GRID_COLUMNS.map((column) => values[row.cells[column].status]),
    ]);
    REPORT_GRID_COLUMNS.forEach((column, offset) => {
      const status = row.cells[column];
      const cell = line.getCell(headers.length + offset + 1);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors[status.status] } };
      if (status.status === "SENT") cell.note = `Sent ${formatDate(status.sentOn)}`;
      if ("dueOn" in status) cell.note = `${status.status === "OVERDUE" ? "Overdue since" : "Due on"} ${formatDate(status.dueOn)}`;
    });
  });

  return Buffer.from(await book.xlsx.writeBuffer());
}
