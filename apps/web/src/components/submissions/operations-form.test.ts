import { describe, expect, it } from "vitest";
import { focusActivities, joinProgressNotes, splitProgressNotes, type OperationsFormOptions } from "./operations-form";

describe("Operations submission form", () => {
  it("round-trips notes and challenges through the existing notes field", () => {
    for (const draft of [
      { notes: "Three classrooms completed.", challenges: "Delivery delayed.\nNew date pending." },
      { notes: "", challenges: "Waiting for parts." },
      { notes: "Existing update with no separate challenges.", challenges: "" },
      { notes: "", challenges: "" },
    ]) {
      expect(splitProgressNotes(joinProgressNotes(draft.notes, draft.challenges))).toEqual(draft);
    }
  });

  it("retains the assigned activity, entered rows and visible errors while focusing a milestone", () => {
    const activities = ["in-scope", "assigned", "edited", "invalid", "outside"].map((id) => ({
      id, title: id, milestoneTitle: "Milestone", siteName: null,
    }));
    const options: OperationsFormOptions = {
      userId: "ops", taskActivityId: "assigned", milestones: [],
      activityMilestones: { "in-scope": "picked" }, approvedTotals: {}, targets: {},
    };
    const rows = focusActivities(activities, options, "picked", { edited: { state: "BLOCKED", note: "" } }, { "state:invalid": "Choose a status." });
    expect(rows.map(({ id }) => id)).toEqual(["assigned", "in-scope", "edited", "invalid"]);
  });
});
