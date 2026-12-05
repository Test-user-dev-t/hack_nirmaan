import { describe, expect, it } from "vitest";
import type { SubmissionFormContext } from "@nirman/shared";
import { buildPayload, initialDraft, toFieldErrors, validateDraft } from "../submission-form";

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
});
