import { describe, expect, it } from "vitest";
import type { SubmissionFormContext } from "@nirman/shared";
import {
  buildPayload,
  draftStorageKey,
  firstErrorStep,
  formatBaselineDelta,
  hasDraftContent,
  initialDraft,
  parseStoredDraft,
  serializeDraft,
  toFieldErrors,
  validateDraft,
  validateStep,
} from "../submission-form";

const context: SubmissionFormContext = {
  today: "2026-12-05",
  kpis: [],
  sites: [],
  activities: [],
  baselines: [{ kpiId: "k", siteId: null, value: "10" }],
  correcting: null,
};

const draft = {
  ...initialDraft(context),
  periodStart: "2026-12-01",
  periodEnd: "2026-12-05",
  values: { "empty|": { value: " ", reason: "" }, "k|": { value: "9", reason: "" } },
};

describe("submission form", () => {
  it("leaves blank values out and puts errors on the right box", () => {
    expect(buildPayload(draft, context).payload.values).toHaveLength(1);
    expect(Object.keys(validateDraft(draft, context))).toEqual(["reason:k|"]);
    expect(toFieldErrors({ "values.0.value": "bad" }, ["k|"], [])).toEqual({ "value:k|": "bad" });
  });

  it("asks for a status when only an activity note was typed", () => {
    const withNote = { ...draft, values: {}, activities: { a: { state: "" as const, note: "x" } } };
    expect(validateDraft(withNote, context)["state:a"]).toBe("Choose a status.");
  });

  it("validates only the active step and skips empty values check on step 2", () => {
    const step1Missing = initialDraft(context);
    expect(Object.keys(validateStep(1, step1Missing, context))).toEqual(["periodStart", "periodEnd"]);
    const periodOnly = { ...initialDraft(context), periodStart: "2026-12-01", periodEnd: "2026-12-05" };
    expect(validateStep(2, periodOnly, context)).toEqual({});
    expect(validateStep(3, periodOnly, context)).toEqual({
      values: "Enter at least one KPI value or activity status.",
    });
    expect(firstErrorStep({ "value:k|": "bad" })).toBe(2);
    expect(firstErrorStep({ periodEnd: "bad" })).toBe(1);
  });

  it("formats baseline delta cleanly without float drift", () => {
    expect(formatBaselineDelta("20", "10")).toEqual({ delta: 10, label: "+10 since last approved" });
    expect(formatBaselineDelta("7", "10")).toEqual({ delta: -3, label: "-3 since last approved" });
    expect(formatBaselineDelta("10.3", "10.1")).toEqual({ delta: 0.2, label: "+0.2 since last approved" });
    expect(formatBaselineDelta("", "10")).toBeNull();
  });

  it("serializes drafts without photos and detects non-empty changes", () => {
    const modified = { ...initialDraft(context), periodStart: "2026-12-01", notes: "Field visit" };
    expect(hasDraftContent(initialDraft(context), context)).toBe(false);
    expect(hasDraftContent(modified, context)).toBe(true);
    expect(draftStorageKey("proj-1")).toContain("proj-1");
    const restored = parseStoredDraft(serializeDraft(modified));
    expect(restored?.notes).toBe("Field visit");
    expect(parseStoredDraft("{bad json")).toBeNull();
  });
});
