import { describe, expect, it } from "vitest";
import { calendarPeriod } from "./calendar-dates";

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

  it("uses Monday through Sunday for a week spanning New Year", () => {
    const week = calendarPeriod({ view: "week", date: "2027-01-01" }, "2026-12-09");
    expect(week.days).toHaveLength(7);
    expect(week).toMatchObject({
      from: "2026-12-28",
      to: "2027-01-03",
      previous: "2026-12-21",
      next: "2027-01-04",
      label: "28 Dec 2026 to 3 Jan 2027",
    });
  });

  it("defaults to the current month when the date and view are invalid", () => {
    expect(calendarPeriod({ view: "unrecognised", date: "2026-02-30" }, "2026-12-09")).toMatchObject({
      view: "month",
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });
});
