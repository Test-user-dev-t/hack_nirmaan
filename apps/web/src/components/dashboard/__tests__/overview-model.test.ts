import { describe, expect, it } from "vitest";
import { activitySeries, reviewCounts } from "@/components/charts/activity-data";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { portfolioFunds, upcomingDeadlines, type DashboardProject } from "../overview-model";

const project: DashboardProject = {
  id: "project-a",
  name: "Digital Learning Centres",
  status: "ACTIVE",
  partners: [],
  program: null,
  health: null,
  milestoneCount: 0,
  money: null,
  submissions: [],
};

describe("overview figures", () => {
  it("compares two seven-day windows in the organisation's time zone", () => {
    const data = activitySeries([
      "2026-12-01T08:00:00Z",
      "2026-12-02T20:00:00Z",
      "2026-12-08T20:00:00Z",
      "2026-12-09T20:00:00Z",
    ], "2026-12-09", "Asia/Kolkata");
    expect(data).toMatchObject({ current: 2, delta: 1, hasActivity: true });
    expect(data.points).toHaveLength(14);
    expect(data.points.at(-1)).toMatchObject({ label: "9 Dec 2026", value: 1 });
    expect(activitySeries([], "2026-12-09", "UTC").hasActivity).toBe(false);
  });

  it("keeps review states distinct and excludes versions that were replaced", () => {
    expect(reviewCounts([
      { state: "submitted", supersededById: null },
      { state: "approved", supersededById: null },
      { state: "changes_requested", supersededById: null },
      { state: "approved", supersededById: "correction" },
    ])).toEqual({ submitted: 1, approved: 1, changes_requested: 1 });
  });

  it("keeps funding origins and currencies separate and counts project expenses once", () => {
    expect(portfolioFunds([
      { ...project, money: { currency: "INR", spent: "0.10", grants: [
        { allocated: "1.01", received: "0.25", fundOrigin: "DOMESTIC" },
        { allocated: "2.02", received: "1.00", fundOrigin: "FCRA" },
      ] } },
      { ...project, id: "b", money: { currency: "INR", spent: "0.20", grants: [{ allocated: "30", received: "1.04", fundOrigin: "DOMESTIC" }] } },
      { ...project, id: "c", money: { currency: "USD", spent: "1", grants: [{ allocated: "2", received: "1.01", fundOrigin: "FCRA" }] } },
      { ...project, id: "d" },
    ])).toEqual([
      { currency: "INR", utilised: "0.30", origins: [
        { origin: "DOMESTIC", committed: "31.01", released: "1.29" },
        { origin: "FCRA", committed: "2.02", released: "1.00" },
      ] },
      { currency: "USD", utilised: "1.00", origins: [{ origin: "FCRA", committed: "2.00", released: "1.01" }] },
    ]);
  });

  it("orders open calendar deadlines and includes today and the final day", () => {
    const item: CalendarItem = {
      id: "report", date: "2026-12-09", kind: "REPORT_DUE", status: "due_soon",
      title: "Quarterly report", projectId: project.id, projectName: project.name, href: "/projects/a",
    };
    expect(upcomingDeadlines([
      { ...item, id: "month", date: "2027-01-08" },
      { ...item, id: "past", date: "2026-12-08" },
      { ...item, id: "far", date: "2027-01-09" },
      { ...item, id: "cancelled", status: "cancelled" },
      { ...item, id: "completed", kind: "ACTIVITY", status: "COMPLETED" },
      item,
    ], "2026-12-09").map(({ id }) => id)).toEqual(["report", "month"]);
  });
});
