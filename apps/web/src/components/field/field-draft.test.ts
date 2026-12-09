import { afterEach, describe, expect, it, vi } from "vitest";
import { fieldSubmissionSchema, type FieldToday, type FieldUpdate } from "@nirman/shared";
import { changeKpiValue, clearDraft, createDraft, draftBody, fieldDraftKey, restoreDraft, saveDraft } from "./field-draft";

const period = { start: "2026-11-01", end: "2026-11-30", label: "November 2026" };
const site: FieldToday = {
  site: { id: "school", name: "Hadapsar school" },
  project: { id: "schools", name: "Digital classrooms" },
  today: "2026-12-09",
  due: period,
  months: [period],
  activities: [],
  kpis: [{ id: "students", name: "Students reached", unit: "students", aggregation: "CUMULATIVE", lastVerified: "12" }],
  baselines: [{ siteId: "school", kpiId: "students", value: "12" }],
  expenseCategories: [],
  recent: [],
};
const capturedAt = "2026-12-08T10:15:00.000Z";

afterEach(() => vi.unstubAllGlobals());

describe("field drafts", () => {
  it("keeps a draft scoped to the account, site and correction", async () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    });
    const key = fieldDraftKey("agent", site.site.id);
    const draft = createDraft(site, "original-id", capturedAt)!;
    await saveDraft(key, { ...draft, notes: "Checked the classroom register." }, []);

    const restored = await restoreDraft(key);
    expect(restored?.draft).toMatchObject({ clientId: draft.clientId, capturedAt, notes: "Checked the classroom register." });
    expect(await restoreDraft(fieldDraftKey("another-agent", site.site.id))).toBeNull();
    expect(await restoreDraft(fieldDraftKey("agent", "another-school"))).toBeNull();
    expect(await restoreDraft(fieldDraftKey("agent", site.site.id, "update-id"))).toBeNull();

    await clearDraft(key, "another-attempt");
    expect(await restoreDraft(key)).not.toBeNull();
    await clearDraft(key, draft.clientId);
    expect(await restoreDraft(key)).toBeNull();
  });

  it("starts a correction from the original period and figures", () => {
    const original: FieldUpdate = {
      id: "update-id", periodStart: "2026-10-01", periodEnd: "2026-10-31", periodLabel: "October 2026",
      submittedAt: capturedAt, state: "changes_requested", reviewerComment: "Check the register.", notes: null,
      activities: [], values: [{ kpiId: "students", value: "15" }], expenses: [], corrected: false,
    };
    const draft = createDraft(site, "correction-id", capturedAt, original)!;
    expect(draftBody(draft, site.site.id, [])).toMatchObject({
      clientId: "correction-id", siteId: "school", periodStart: original.periodStart,
      periodEnd: original.periodEnd, values: original.values, evidence: [],
    });
  });

  it("omits blank figures and validates a decrease against the site's baseline", () => {
    const draft = createDraft(site, "original-id", capturedAt)!;
    draft.values = [{ kpiId: "students", value: "  " }];
    expect(draftBody(draft, site.site.id, []).values).toEqual([]);

    draft.values = [{ kpiId: "students", value: "10" }];
    const schema = fieldSubmissionSchema(site);
    expect(schema.safeParse(draftBody(draft, site.site.id, [])).success).toBe(false);
    draft.values[0].decreaseReason = "Removed two duplicate counts.";
    expect(schema.safeParse(draftBody(draft, site.site.id, [])).success).toBe(true);
  });
});

describe("KPI stepper", () => {
  it("steps from the verified baseline or zero and keeps values non-negative", () => {
    expect(changeKpiValue("", 1, "12")).toBe("13");
    expect(changeKpiValue("", 1, null)).toBe("1");
    expect(changeKpiValue("0.25", -1, null)).toBe("0");
  });

  it("preserves decimal precision and the allowed range", () => {
    expect(changeKpiValue("999999999998.0001", 1, null)).toBe("999999999999.0001");
    expect(changeKpiValue("999999999999.0001", 1, null)).toBe("999999999999.0001");
    expect(changeKpiValue("1e3", 1, null)).toBe("1e3");
  });
});
