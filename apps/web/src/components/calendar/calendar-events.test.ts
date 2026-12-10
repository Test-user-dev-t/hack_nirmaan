import { expect, it } from "vitest";
import { calendarEvents, filterCalendarEvents, type CalendarSchedule } from "./calendar-events";

it("shows a shared instalment once and matches it from either linked project", () => {
  const schedule: CalendarSchedule = {
    today: "2026-12-10",
    projects: [{ id: "a", code: "A", name: "First" }, { id: "b", code: "B", name: "Second" }],
    milestones: [], reportDues: [],
    activities: [{ id: "activity", projectId: "b", title: "Site visit", date: "2026-12-12" }],
    instalments: [{ id: "inst", grantId: "grant", grantTitle: "Grant", label: "Second payment",
      date: "2026-12-11", status: "upcoming", projectIds: ["a", "b"] }],
  };
  const events = calendarEvents(schedule);
  expect(filterCalendarEvents(events, "all", "a").map(({ id }) => id)).toEqual(["instalment-inst"]);
  expect(filterCalendarEvents(events, "all", "b").map(({ id }) => id)).toEqual(["instalment-inst", "activity-activity"]);
  expect(filterCalendarEvents(events, "activity", "b").map(({ href }) => href)).toEqual(["/projects/b?tab=milestones"]);
});
