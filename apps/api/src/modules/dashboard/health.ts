import { PROJECT_HEALTH, isLowerValue, type HealthCounts, type ProjectHealth } from "@nirman/shared";

export const STALE_AFTER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface HealthInput {
  /** Date-only (UTC midnight). */
  today: Date;
  projectStart: Date;
  milestones: readonly { title: string; targetDate: Date; done: boolean }[];
  latestSubmissionAt: Date | null;
  kpis: readonly { name: string; achieved: string; planned: string | null }[];
}

export interface HealthResult {
  status: ProjectHealth;
  overdue: boolean;
  stale: boolean;
  behindPlan: boolean;
  reasons: string[];
}

/** Whole calendar days (UTC) between two moments, ignoring the time of day. */
function days(from: Date, to: Date): number {
  const day = (date: Date) => Math.floor(date.getTime() / DAY_MS);
  return day(to) - day(from);
}

/**
 * The project status rules, in one place. Most severe wins:
 * Overdue (a milestone past its date and not done) > Stale (no update for 14+ days)
 * > Behind plan (an approved KPI value below today's planned value) > On track.
 */
export function computeProjectHealth(input: HealthInput): HealthResult {
  const reasons: string[] = [];

  const late = input.milestones.filter((m) => !m.done && m.targetDate.getTime() < input.today.getTime());
  for (const milestone of late) {
    reasons.push(`Milestone "${milestone.title}" is ${days(milestone.targetDate, input.today)} days overdue`);
  }

  // Without any update, the clock starts at the project start date.
  const since = input.latestSubmissionAt ?? input.projectStart;
  const quietDays = days(since, input.today);
  const stale = quietDays >= STALE_AFTER_DAYS;
  if (stale) {
    reasons.push(
      input.latestSubmissionAt ? `No update for ${quietDays} days` : `No update since the project started ${quietDays} days ago`
    );
  }

  const behind = input.kpis.filter((kpi) => kpi.planned !== null && isLowerValue(kpi.achieved, kpi.planned));
  for (const kpi of behind) {
    reasons.push(`${kpi.name}: ${kpi.achieved} approved, ${kpi.planned} planned by now`);
  }

  const status: ProjectHealth =
    late.length > 0 ? "overdue" : stale ? "stale" : behind.length > 0 ? "behind_plan" : "on_track";
  return { status, overdue: late.length > 0, stale, behindPlan: behind.length > 0, reasons };
}

export function healthSeverity(health: ProjectHealth): number {
  return PROJECT_HEALTH.indexOf(health);
}

export function emptyHealthCounts(): HealthCounts {
  return { overdue: 0, stale: 0, behind_plan: 0, on_track: 0 };
}
