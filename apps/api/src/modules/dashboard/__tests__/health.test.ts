import { describe, expect, it } from "vitest";
import { parseDateOnly } from "@nirman/shared";
import { computeProjectHealth, type HealthInput } from "../health";

const today = parseDateOnly("2026-12-05");
const d = parseDateOnly;
const fine: HealthInput = {
  today,
  projectStart: d("2026-01-01"),
  milestones: [{ title: "Later", targetDate: d("2027-01-01"), done: false }],
  latestSubmissionAt: new Date("2026-12-01T10:00:00Z"),
  kpis: [{ name: "Students", achieved: "100", planned: "100" }],
};

describe("project health rules", () => {
  it("is on track when nothing is wrong", () => {
    expect(computeProjectHealth(fine)).toMatchObject({ status: "on_track", reasons: [] });
  });

  it("is overdue when a milestone is past its date and not done", () => {
    const late = { ...fine, milestones: [{ title: "Setup", targetDate: d("2026-12-04"), done: false }] };
    expect(computeProjectHealth(late)).toMatchObject({ status: "overdue", reasons: ['Milestone "Setup" is 1 days overdue'] });
  });

  it("is not overdue when the late milestone is done, or due today", () => {
    expect(computeProjectHealth({ ...fine, milestones: [{ title: "A", targetDate: d("2026-11-01"), done: true }] }).status).toBe("on_track");
    expect(computeProjectHealth({ ...fine, milestones: [{ title: "A", targetDate: today, done: false }] }).status).toBe("on_track");
  });

  it("is stale after 14 days without an update, not after 13", () => {
    expect(computeProjectHealth({ ...fine, latestSubmissionAt: new Date("2026-11-21T09:00:00Z") }).status).toBe("stale");
    expect(computeProjectHealth({ ...fine, latestSubmissionAt: new Date("2026-11-22T09:00:00Z") }).status).toBe("on_track");
  });

  it("counts from the project start when nothing was ever submitted", () => {
    expect(computeProjectHealth({ ...fine, latestSubmissionAt: null }).status).toBe("stale");
    expect(computeProjectHealth({ ...fine, latestSubmissionAt: null, projectStart: d("2026-11-25") }).status).toBe("on_track");
  });

  it("is behind plan when an approved value is below today's planned value", () => {
    const behind = { ...fine, kpis: [{ name: "Students", achieved: "99.5", planned: "100" }] };
    expect(computeProjectHealth(behind)).toMatchObject({
      status: "behind_plan",
      reasons: ["Students: 99.5 approved, 100 planned by now"],
    });
    expect(computeProjectHealth({ ...fine, kpis: [{ name: "S", achieved: "0", planned: null }] }).status).toBe("on_track");
  });

  it("lets the most severe status win and keeps every reason", () => {
    const all = {
      ...fine,
      milestones: [{ title: "Setup", targetDate: d("2026-11-01"), done: false }],
      latestSubmissionAt: null,
      kpis: [{ name: "S", achieved: "1", planned: "5" }],
    };
    expect(computeProjectHealth(all)).toMatchObject({ status: "overdue", overdue: true, stale: true, behindPlan: true });
    expect(computeProjectHealth(all).reasons).toHaveLength(3);
    expect(computeProjectHealth({ ...all, milestones: [] }).status).toBe("stale");
  });
});
