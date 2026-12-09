import { describe, expect, it } from "vitest";
import { calendarFilters, calendarHref, calendarPeriod } from "./calendar-dates";

describe("calendar periods", () => {
  it("requests only the dates of the selected month and pads the grid to whole weeks", () => {
    const month = calendarPeriod({ date: "2028-02-24" }, "2026-12-09");
    expect(month).toMatchObject({
      from: "2028-02-01",
      to: "2028-02-29",
      previous: "2028-01-01",
      next: "2028-03-01",
    });
    expect(month.days[0]).toBe("2028-01-31");
    expect(month.days.at(-1)).toBe("2028-03-05");
    expect(month.days.length % 7).toBe(0);
  });

  it("keeps the same date range for the agenda and month views over New Year", () => {
    expect(calendarPeriod({ view: "agenda", date: "2027-01-01" }, "2026-12-09")).toMatchObject({
      view: "agenda",
      from: "2027-01-01",
      to: "2027-01-31",
      previous: "2026-12-01",
      next: "2027-02-01",
      label: "January 2027",
    });
  });

  it("uses the current month and default view for invalid inputs", () => {
    expect(calendarPeriod({ view: "unknown", date: "2026-02-30" }, "2026-12-09")).toMatchObject({
      view: "month",
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });
});

describe("calendar filters", () => {
  it("validates type and project filters from the URL", () => {
    expect(calendarFilters({ type: "REPORT_DUE", projectId: "project-a" })).toEqual({
      type: "REPORT_DUE",
      projectId: "project-a",
    });
    expect(calendarFilters({ type: "unknown", projectId: ["project-a", "project-b"] })).toEqual({
      type: undefined,
      projectId: undefined,
    });
  });

  it("keeps both filters when changing the month or switching views", () => {
    const filters = calendarFilters({ type: "REPORT_DUE", projectId: "project-a" });
    expect(calendarHref({ ...filters, date: "2027-01-01", view: "agenda" }))
      .toBe("/calendar?date=2027-01-01&view=agenda&type=REPORT_DUE&projectId=project-a");
    expect(calendarHref({ ...filters, view: "month" })).toBe("/calendar?type=REPORT_DUE&projectId=project-a");
  });
});
