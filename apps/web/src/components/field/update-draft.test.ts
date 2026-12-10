import { describe, expect, it } from "vitest";
import type { FieldToday, FieldUpdate } from "@nirman/shared";
import { newUpdateDraft, updateIssue, updatePayload } from "./update-draft";

const today: FieldToday = {
  today: "2026-12-10",
  site: { id: "site-east", name: "East" },
  project: { id: "project", name: "Site project" },
  due: { start: "2026-11-01", end: "2026-11-30", label: "November 2026" },
  months: [],
  activities: [{ id: "activity-1", title: "Teach", outcome: "done" }],
  kpis: [{ id: "kpi-1", name: "Children reached", unit: "children", lastVerified: "30", aggregation: "CUMULATIVE" }],
  baselines: [{ siteId: "site-east", kpiId: "kpi-1", value: "30" }],
  recent: [],
  expenseCategories: [],
};

describe("guided field update", () => {
  it("uses the API's baseline rules and waits for the activity step before asking for an entry", () => {
    const draft = newUpdateDraft(today);
    expect(draft.activities).toEqual({});
    expect(updateIssue(draft, today, 0)).toBeNull();
    expect(updateIssue(draft, today, 1)).toMatchObject({ step: 1, message: "Tell us about at least one activity or number." });
    draft.values["kpi-1"] = "25";
    expect(updateIssue(draft, today, 0)).toMatchObject({ step: 0, message: expect.stringContaining("Say why.") });
    draft.decreaseReasons["kpi-1"] = "Duplicate attendance removed.";
    draft.activities["activity-1"] = { outcome: "partly", note: "" };
    expect(updateIssue(draft, today, 1)).toMatchObject({ step: 1, message: "Say briefly what happened." });
  });

  it("preserves the correction period, stable client ID and photo consent in the replay payload", () => {
    const source: FieldUpdate = {
      id: "original", periodStart: "2026-10-01", periodEnd: "2026-10-31", periodLabel: "October 2026",
      submittedAt: "2026-11-02T08:00:00Z", state: "changes_requested", reviewerComment: "Check the count", corrected: false,
      notes: "Review this", activities: [{ activityId: "activity-1", outcome: "done", note: null }],
      values: [{ kpiId: "kpi-1", value: "30" }], expenses: [],
    };
    const draft = newUpdateDraft(today, source);
    expect(draft.correction).toEqual({ id: "original", periodLabel: source.periodLabel, reviewerComment: "Check the count" });
    draft.photos = [
      { id: "photo-1", contentType: "image/png", file: new File(["test"], "one.png", { type: "image/png" }), consentForReports: true },
      { id: "photo-2", contentType: "image/png", file: new File(["test"], "two.png", { type: "image/png" }), consentForReports: false },
    ];
    const pending = { ...draft, capturedAt: "2026-12-10T15:00:00Z" };
    const uploaded = pending.photos.map((item) => ({ ...item, upload: { uploadedAt: 1, blobName: `uploads/${item.id}` } }));
    const body = updatePayload({ ...pending, photos: uploaded }, today.site.id);
    expect(body).toMatchObject({
      clientId: draft.clientId, capturedAt: pending.capturedAt,
      periodStart: "2026-10-01", periodEnd: "2026-10-31",
      values: [{ kpiId: "kpi-1", value: "30" }],
      evidence: [
        { blobName: "uploads/photo-1", consentForReports: true },
        { blobName: "uploads/photo-2", consentForReports: false },
      ],
    });
    expect(updatePayload(pending, today.site.id).evidence).toHaveLength(0);
  });
});
