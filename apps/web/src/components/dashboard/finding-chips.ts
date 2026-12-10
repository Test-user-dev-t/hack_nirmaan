import type { ProjectHealth, ProjectHealthRow } from "@nirman/shared";

/** Up to this many projects, every project gets a chip. */
export const FINDING_ALL_CHIPS_UP_TO = 24;
/** Past that, only this many chips, all needing attention, most serious first. */
export const FINDING_ATTENTION_CHIPS = 12;

const SEVERITY: ProjectHealth[] = ["overdue", "behind_plan", "stale", "on_track"];

/**
 * Which project chips the portfolio finding shows. A small portfolio shows every project; a large
 * one shows only the most serious that need attention and counts the rest, so the card stays one
 * size at 20 projects or 2,000.
 */
export function findingChips(rows: readonly ProjectHealthRow[]) {
  if (rows.length <= FINDING_ALL_CHIPS_UP_TO) return { shown: [...rows], moreAttention: 0, onTrackHidden: 0 };
  const attention = rows
    .filter((row) => row.status !== "on_track")
    .sort((a, b) => SEVERITY.indexOf(a.status) - SEVERITY.indexOf(b.status));
  const shown = attention.slice(0, FINDING_ATTENTION_CHIPS);
  return { shown, moreAttention: attention.length - shown.length, onTrackHidden: rows.length - attention.length };
}
