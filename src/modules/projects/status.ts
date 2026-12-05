/** Milestone status is computed from the target date at read time. It is never stored. */

export const DUE_SOON_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

export type MilestoneStatus = "upcoming" | "due_soon" | "overdue";

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: "Upcoming",
  due_soon: "Due soon",
  overdue: "Overdue",
};

/** Both arguments are date-only values (UTC midnight). A milestone due today is "due soon". */
export function computeMilestoneStatus(
  targetDate: Date,
  currentDate: Date
): MilestoneStatus {
  const daysLeft = Math.round(
    (targetDate.getTime() - currentDate.getTime()) / DAY_MS
  );
  if (daysLeft < 0) return "overdue";
  if (daysLeft <= DUE_SOON_DAYS) return "due_soon";
  return "upcoming";
}

/** Earliest target date that is today or later, or null when none is left. */
export function nextMilestoneDate(
  targetDates: readonly Date[],
  currentDate: Date
): Date | null {
  const ahead = targetDates
    .filter((date) => date.getTime() >= currentDate.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  return ahead[0] ?? null;
}
