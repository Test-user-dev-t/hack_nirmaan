import { describe, expect, it } from "vitest";
import type { SubmissionDetail, SubmissionListItem } from "@nirman/shared";
import { compareValues, pickBaseline } from "../review-comparison";

function item(id: string, periodStart: string, state: SubmissionListItem["state"], extra: Partial<SubmissionListItem> = {}): SubmissionListItem {
  return {
    id,
    periodStart,
    periodEnd: periodStart.replace(/-01$/, "-28"),
    submittedAt: periodStart,
    submittedByName: "Ops",
    state,
    supersedesId: null,
    supersededById: null,
    photoCount: 0,
    ...extra,
  };
}

function detail(id: string, periodStart: string, values: SubmissionDetail["values"]): SubmissionDetail {
  return { ...item(id, periodStart, "submitted"), notes: null, values, activities: [], evidence: [], reviews: [] };
}

describe("pickBaseline", () => {
  const current = detail("now", "2026-12-01", []);

  it("picks the newest approved update from an earlier period", () => {
    const all = [item("sep", "2026-09-01", "approved"), item("nov", "2026-11-01", "approved"), item("now", "2026-12-01", "submitted")];
    expect(pickBaseline(current, all)?.id).toBe("nov");
  });

  it("skips updates that are waiting, sent back, or corrected", () => {
    const all = [
      item("oct", "2026-10-01", "approved"),
      item("nov-corrected", "2026-11-01", "approved", { supersededById: "x" }),
      item("nov-waiting", "2026-11-01", "submitted"),
      item("nov-back", "2026-11-01", "changes_requested"),
    ];
    expect(pickBaseline(current, all)?.id).toBe("oct");
  });

  it("uses submission time when approved candidates have the same period", () => {
    const first = item("first", "2026-11-01", "approved", { submittedAt: "2026-11-28T08:00:00Z" });
    const later = item("later", "2026-11-01", "approved", { submittedAt: "2026-11-28T09:00:00Z" });
    expect(pickBaseline(current, [first, later])?.id).toBe("later");
  });

  it("returns null when nothing earlier is approved", () => {
    expect(pickBaseline(current, [item("now", "2026-12-01", "submitted")])).toBeNull();
  });
});

describe("compareValues", () => {
  const value = (kpiName: string, siteName: string | null, v: string) => ({ kpiName, siteName, unit: "students", value: v });

  it("matches by KPI and site and gives the direction of change", () => {
    const before = detail("nov", "2026-11-01", [value("Students", "A", "180"), value("Students", "B", "165"), value("Sessions", null, "4")]);
    const now = detail("now", "2026-12-01", [value("Students", "A", "190"), value("Students", "B", "160"), value("Sessions", null, "4"), value("New KPI", null, "1")]);
    expect(compareValues(now, before).map((r) => [r.siteName ?? r.kpiName, r.change, r.difference])).toEqual([
      ["A", "up", 10],
      ["B", "down", -5],
      ["Sessions", "same", 0],
      ["New KPI", "new", null],
    ]);
  });

  it("marks everything new when there is no baseline", () => {
    const now = detail("now", "2026-12-01", [value("Students", "A", "10")]);
    expect(compareValues(now, null)[0]?.change).toBe("new");
  });
});
