import { describe, expect, it } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { computeMilestoneStatus, nextMilestoneDate } from "../status";
import { today } from "../today";

const now = parseDateOnly("2026-12-05");

describe("milestone status", () => {
  it.each([
    ["2026-12-04", "overdue"],
    ["2026-12-05", "due_soon"],
    ["2026-12-19", "due_soon"],
    ["2026-12-20", "upcoming"],
  ])("a milestone due %s is %s", (date, expected) => {
    expect(computeMilestoneStatus(parseDateOnly(date), now)).toBe(expected);
  });

  it("picks the earliest date that has not passed", () => {
    const dates = ["2027-03-01", "2026-01-01", "2026-12-31"].map(parseDateOnly);
    expect(nextMilestoneDate(dates, now)).toEqual(parseDateOnly("2026-12-31"));
    expect(nextMilestoneDate([parseDateOnly("2026-01-01")], now)).toBeNull();
  });

  it("uses the calendar date of the organisation's time zone", () => {
    const lateEveningUtc = new Date("2026-12-05T20:00:00Z");
    expect(today(lateEveningUtc, "Asia/Kolkata")).toEqual(parseDateOnly("2026-12-06"));
    expect(today(lateEveningUtc, "UTC")).toEqual(now);
  });
});
