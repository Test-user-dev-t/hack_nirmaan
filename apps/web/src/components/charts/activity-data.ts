import { formatDate, parseDateOnly, toDateOnly, type SubmissionListItem } from "@nirman/shared";
import type { SparkPoint } from "./recharts";

export function dayOffset(date: string, offset: number): string {
  const result = parseDateOnly(date);
  result.setUTCDate(result.getUTCDate() + offset);
  return toDateOnly(result);
}

export function dailyCounts(dates: string[], start: string, length: number): SparkPoint[] {
  const counts = new Map<string, number>();
  for (const day of dates) counts.set(day, (counts.get(day) ?? 0) + 1);
  return Array.from({ length }, (_, index) => {
    const day = dayOffset(start, index);
    return { label: formatDate(day), value: counts.get(day) ?? 0 };
  });
}

export function activitySeries(dates: string[], today: string, timeZone: string) {
  const dateOnly = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone,
  });
  const keys = dates.map((date) => {
    const parts = dateOnly.formatToParts(new Date(date));
    const year = parts.find(({ type }) => type === "year")?.value;
    const month = parts.find(({ type }) => type === "month")?.value;
    const day = parts.find(({ type }) => type === "day")?.value;
    return `${year}-${month}-${day}`;
  });
  const daily = dailyCounts(keys, dayOffset(today, -13), 14);
  const total = (points: SparkPoint[]) => points.reduce((sum, { value }) => sum + value, 0);
  const current = total(daily.slice(7));
  const previous = total(daily.slice(0, 7));
  return { current, delta: current - previous, points: daily, hasActivity: current + previous > 0 };
}

export function weekChange(delta: number): string {
  if (!delta) return "No change from prior 7 days";
  return `${delta > 0 ? "+" : "−"}${Math.abs(delta)} vs. prior 7 days`;
}

export function reviewCounts(submissions: Pick<SubmissionListItem, "state" | "supersededById">[]) {
  const counts = { submitted: 0, approved: 0, changes_requested: 0 };
  for (const submission of submissions) {
    if (submission.supersededById === null) counts[submission.state] += 1;
  }
  return counts;
}
