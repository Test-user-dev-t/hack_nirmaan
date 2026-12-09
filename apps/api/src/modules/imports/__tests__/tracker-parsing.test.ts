import { readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { readTrackerWorkbook } from "../tracker-workbook";
import { workbookDay, workbookFinancialYear, workbookPeriod } from "../workbook-dates";

export const fixtureUrl = new URL("../__fixtures__/synthetic-tracker.xlsx", import.meta.url);

describe("tracker dates", () => {
  it.each([
    ["April 2025 - March 2026", "2025-04-01", "2026-03-31"],
    ["APR'25 TO MAR'26", "2025-04-01", "2026-03-31"],
    ["Sep 24 - Aug 25", "2024-09-01", "2025-08-31"],
    ["1st April 2025 – 28th February 2026", "2025-04-01", "2026-02-28"],
    ["Apr’25–Feb’26", "2025-04-01", "2026-02-28"],
    ["01/04/2025 to 31/03/2026", "2025-04-01", "2026-03-31"],
    ["2025-04-01 - 2026-03-31", "2025-04-01", "2026-03-31"],
  ])("reads the period %s", (text, startDate, endDate) => {
    expect(workbookPeriod(text)).toEqual({ startDate, endDate });
  });

  it.each([
    ["2025-02-28", "2025-02-28"],
    ["28/02/25", "2025-02-28"],
    ["5th Feb 2025", "2025-02-05"],
    [new Date("2025-02-28"), "2025-02-28"],
    [45716, "2025-02-28"],
  ])("reads the single date %s", (value, date) => {
    expect(workbookDay(value, "start")).toBe(date);
  });

  it("recognises financial years, Excel's alternate epoch and impossible dates", () => {
    expect(workbookFinancialYear("FY 2025-26")).toEqual({ startDate: "2025-04-01", endDate: "2026-03-31" });
    expect(workbookDay(0, "start", true)).toBe("1904-01-01");
    expect(workbookDay(60, "start")).toBeNull();
    expect(workbookDay("29/02/2025", "start")).toBeNull();
    expect(workbookPeriod("31 April 2025 - March 2026")).toBeNull();
    expect(workbookPeriod("some time in 2025")).toBeNull();
  });
});

it("parses the synthetic multi-tab tracker and ignores aggregate dashboard and report tabs", async () => {
  const result = await readTrackerWorkbook(await readFile(fixtureUrl));
  expect(result.projects).toHaveLength(7);
  expect(result.lineItems).toHaveLength(7);
  expect(result.projects[0]).toMatchObject({
    site: "Maple Site", state: "Telangana", status: "ACTIVE",
    details: { beneficiaries: 125, financialYear: "2025-26", type: "New" },
    problems: [
      { field: "State", severity: "warning" },
      { field: "Project lead email", severity: "warning" },
    ],
  });
  expect(result.lineItems[0]).toMatchObject({
    status: "BLOCKED", startDate: "2025-04-03", endDate: "2025-04-28",
    monthUpdates: [
      { date: "2025-04-01", text: "Supplies delivered." },
      { date: "2025-05-01", text: "Staff orientation finished." },
    ],
  });
});

it("reports invalid dates, reversed periods and unknown statuses by row and strips contact data from notes", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(fixtureUrl.pathname);
  const dashboard = book.getWorksheet("Education - Dashboard")!;
  dashboard.getCell("N2").value = "2025 nearly April onwards";
  dashboard.getCell("P2").value = "Unidentified status";
  dashboard.getCell("N3").value = "Mar 26 - Apr 25";
  const details = book.getWorksheet("Education - Detailed Projects")!;
  details.getCell("I2").value = "31 April 2025";
  details.getCell("I3").value = "2026-03-01";
  details.getCell("K3").value = "Needs a label";
  details.getCell("L2").value = "Supplies arrived. Contact june@example.invalid or +91 89456 78901.";
  details.getCell("M1").value = new Date("2025-05-25");
  details.getCell("M1").numFmt = "mmm-yy";
  const result = await readTrackerWorkbook(Buffer.from(await book.xlsx.writeBuffer()));
  expect(result.projects[0]?.problems).toEqual(expect.arrayContaining([
    expect.objectContaining({ field: "MoU duration", severity: "error" }),
    expect.objectContaining({ field: "Status", severity: "error" }),
  ]));
  expect(result.projects[1]?.problems).toContainEqual(expect.objectContaining({
    field: "MoU duration", message: "The start date is after the end date.",
  }));
  expect(result.lineItems[0]?.problems).toEqual(expect.arrayContaining([
    expect.objectContaining({ field: "Start date", severity: "error" }),
    expect.objectContaining({ severity: "warning", message: "Contact details were removed." }),
  ]));
  const notes = result.lineItems[0]?.monthUpdates;
  expect(notes?.[1]?.date).toBe("2025-05-01");
  expect(JSON.stringify(notes)).not.toMatch(/example\.invalid|89456/);
  expect(result.lineItems[1]?.problems).toEqual(expect.arrayContaining([
    expect.objectContaining({ field: "End date", message: "The start date is after the end date." }),
    expect.objectContaining({ field: "Status", severity: "error" }),
  ]));
});
