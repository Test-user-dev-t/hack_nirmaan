import type { SubmissionDetail, SubmissionListItem } from "@nirman/shared";

export type Change = "up" | "down" | "same" | "new";

export interface ComparedValue {
  kpiName: string;
  siteName: string | null;
  unit: string;
  value: string;
  previous: string | null;
  difference: number | null;
  change: Change;
}

/**
 * The approved update this one should be compared with: the newest approved, not corrected,
 * whose period starts before this one's. Null when there is none yet.
 */
export function pickBaseline(current: SubmissionDetail, all: SubmissionListItem[]): SubmissionListItem | null {
  const candidates = all
    .filter((s) => s.id !== current.id && s.state === "approved" && !s.supersededById && s.periodStart < current.periodStart)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.submittedAt.localeCompare(a.submittedAt));
  return candidates[0] ?? null;
}

const key = (kpiName: string, siteName: string | null) => `${kpiName}\u0000${siteName ?? ""}`;

/** Each value in this update next to the same KPI and site in the baseline, with the direction of change. */
export function compareValues(current: SubmissionDetail, baseline: SubmissionDetail | null): ComparedValue[] {
  const before = new Map((baseline?.values ?? []).map((v) => [key(v.kpiName, v.siteName), v.value]));
  return current.values.map((v) => {
    const previous = before.get(key(v.kpiName, v.siteName)) ?? null;
    if (previous === null) {
      return { ...v, previous, difference: null, change: "new" };
    }
    const difference = Number((Number(v.value) - Number(previous)).toFixed(4));
    const change: Change = difference > 0 ? "up" : difference < 0 ? "down" : "same";
    return { ...v, previous, difference, change };
  });
}
