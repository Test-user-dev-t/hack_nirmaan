import { createElement as h } from "react";
import { Document, Page, StyleSheet, Text, renderToBuffer } from "@react-pdf/renderer";
import ExcelJS from "exceljs";
import { formatDate, type ReportCell, type ReportTable } from "@nirman/shared";
import type { UtilisationCertificate } from "@/modules/partners/utilisation-certificate";
import { addReportTable } from "./excel";
import { renderReportTable } from "./pdf";

const title = "Utilisation certificate";
const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#141c24" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", color: "#1d4ed8", marginBottom: 6 },
  note: { color: "#526075", marginTop: 8 },
});

const money = (number: string): ReportCell => ({ number, format: "money" });

export async function renderUtilisationCertificate(data: UtilisationCertificate) {
  const { currency, fy, format, received, spent, balance, hasUnattributedSpending } = data;
  const period = `FY ${fy} (${formatDate(data.start)} to ${formatDate(data.end)})`;
  const note = hasUnattributedSpending
    ? "Approved spending on projects with several grants is excluded because it has no grant assignment. The balance shown is before any share of that spending."
    : "The balance is the amount received during this financial year less approved spending during the same period.";
  const totals: ReportTable = {
    key: "money",
    title: "Financial year totals",
    columns: ["Item", currency],
    widths: [5, 2],
    rows: [
      ["Received", money(received)],
      [hasUnattributedSpending ? "Approved spending attributed to this grant" : "Approved spending", money(spent)],
      [hasUnattributedSpending ? "Balance before unassigned spending" : "Balance", money(balance)],
    ],
    empty: "",
  };
  const categories: ReportTable = {
    key: "spending",
    title: "Approved spending by category",
    columns: ["Expense category", currency],
    widths: [5, 2],
    rows: data.categories.map(({ category, amount }) => [category, money(amount)]),
    empty: "No approved spending attributed to this grant for this financial year.",
  };
  const fileName = `utilisation-certificate-${fy}.${format}`;

  if (format === "pdf") {
    const document = h(Document, { title, author: "Nirmaan" }, h(Page, { size: "A4", style: styles.page },
      h(Text, { style: styles.title }, title),
      h(Text, null, data.title),
      h(Text, null, data.partnerName),
      h(Text, null, period),
      h(Text, { style: styles.note }, note),
      renderReportTable(totals),
      renderReportTable(categories),
    ));
    return {
      fileName,
      contentType: "application/pdf",
      body: await renderToBuffer(document as Parameters<typeof renderToBuffer>[0]),
    };
  }

  const book = new ExcelJS.Workbook();
  book.creator = "Nirmaan";
  const overview = book.addWorksheet("Certificate");
  overview.columns = [{ width: 22 }, { width: 65 }];
  overview.addRows([[title], ["Grant", data.title], ["Funder", data.partnerName], ["Financial year", period], ["Scope", note]]);
  overview.getRow(1).font = { bold: true, size: 14 };
  overview.getCell("B5").alignment = { wrapText: true };
  overview.getRow(5).height = 60;
  addReportTable(book, "Totals", totals);
  addReportTable(book, "Spending by category", categories);
  return {
    fileName,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: Buffer.from(await book.xlsx.writeBuffer()),
  };
}
