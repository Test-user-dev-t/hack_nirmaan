import { parseDateOnly, toDateOnly } from "@nirman/shared";
import { z } from "zod";

export type CalendarView = "month" | "week";

export interface CalendarQuery {
  date?: string | string[];
  view?: string | string[];
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const monthLabel = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fullDayLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function offsetDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function monthStart(date: Date, offset = 0): Date {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + offset);
  return result;
}

function monday(date: Date): Date {
  return offsetDays(date, -((date.getUTCDay() + 6) % 7));
}

export function calendarPeriod(query: CalendarQuery, today: string, reportOnly: boolean) {
  const date = z.iso.date().safeParse(query.date);
  const anchor = parseDateOnly(date.success ? date.data : today);
  const view: CalendarView = !reportOnly && query.view === "week" ? "week" : "month";
  const week = view === "week";
  const from = week ? monday(anchor) : monthStart(anchor);
  const to = week ? offsetDays(from, 6) : offsetDays(monthStart(anchor, 1), -1);
  const gridStart = monday(from);
  const gridEnd = offsetDays(monday(to), 6);
  const days: string[] = [];
  for (let day = gridStart; day <= gridEnd; day = offsetDays(day, 1)) {
    days.push(toDateOnly(day));
  }
  const sameYear = from.getUTCFullYear() === to.getUTCFullYear();
  const weekStart = (sameYear ? dayLabel : fullDayLabel).format(from);

  return {
    view,
    date: toDateOnly(anchor),
    from: toDateOnly(from),
    to: toDateOnly(to),
    previous: toDateOnly(week ? offsetDays(from, -7) : monthStart(anchor, -1)),
    next: toDateOnly(week ? offsetDays(from, 7) : monthStart(anchor, 1)),
    label: week ? `${weekStart} to ${fullDayLabel.format(to)}` : monthLabel.format(from),
    days,
  };
}

export type CalendarPeriod = ReturnType<typeof calendarPeriod>;
