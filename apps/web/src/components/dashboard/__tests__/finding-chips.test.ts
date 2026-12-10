import { describe, expect, it } from "vitest";
import type { ProjectHealth, ProjectHealthRow } from "@nirman/shared";
import { FINDING_ALL_CHIPS_UP_TO, FINDING_ATTENTION_CHIPS, findingChips } from "../finding-chips";

const row = (id: string, status: ProjectHealth) => ({ id, code: id, name: id, status }) as unknown as ProjectHealthRow;
const many = (n: number, status: ProjectHealth, prefix: string) => Array.from({ length: n }, (_, i) => row(`${prefix}${i}`, status));

describe("findingChips", () => {
  it("shows every project in a small portfolio", () => {
    const rows = [...many(20, "on_track", "ok"), ...many(4, "overdue", "late")];
    expect(findingChips(rows)).toEqual({ shown: rows, moreAttention: 0, onTrackHidden: 0 });
  });

  it("caps a large portfolio to the most serious, and counts the rest", () => {
    const rows = [...many(60, "on_track", "ok"), ...many(10, "stale", "quiet"), ...many(8, "overdue", "late")];
    const result = findingChips(rows);
    expect(rows.length).toBeGreaterThan(FINDING_ALL_CHIPS_UP_TO);
    expect(result.shown).toHaveLength(FINDING_ATTENTION_CHIPS);
    expect(result.shown.slice(0, 8).every((r) => r.status === "overdue")).toBe(true);
    expect(result.shown.some((r) => r.status === "on_track")).toBe(false);
    expect(result.moreAttention).toBe(18 - FINDING_ATTENTION_CHIPS);
    expect(result.onTrackHidden).toBe(60);
  });

  it("shows no chips when a large portfolio is all on track", () => {
    expect(findingChips(many(40, "on_track", "ok"))).toEqual({ shown: [], moreAttention: 0, onTrackHidden: 40 });
  });
});
