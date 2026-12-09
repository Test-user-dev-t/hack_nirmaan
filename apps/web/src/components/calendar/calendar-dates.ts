import { idSchema, parseDateOnly, toDateOnly } from "@nirman/shared";
import { z } from "zod";
import type { CalendarKind } from "@/lib/api-types/calendar";

export type CalendarView = "month" | "agenda";

export interface CalendarQuery {
  date?: string | string[];
  view?: string | string[];
  type?: string | string[];
  projectId?: string | string[];
}

export interface CalendarFilters {
  type?: CalendarKind;
  projectId?: string;
}

export const CALENDAR_KINDS = ["REPORT_DUE", "INSTALMENT", "MILESTONE", "TASK", "ACTIVITY"] as const satisfies readonly CalendarKind[];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const monthLabel = new Intl.DateTimeFormat("en-IN", {
  month: "long",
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

export function calendarFilters(query: CalendarQuery): CalendarFilters {
  const type = z.enum(CALENDAR_KINDS).safeParse(query.type);
  const project = idSchema.safeParse(query.projectId);
  return { type: type.data, projectId: project.data };
}

export function calendarHref({ date, view, type, projectId }: CalendarFilters & { date?: string; view: CalendarView }) {
  const search = new URLSearchParams();
  if (date) search.set("date", date);
  if (view === "agenda") search.set("view", view);
  if (type) search.set("type", type);
  if (projectId) search.set("projectId", projectId);
  return search.size ? `/calendar?${search}` : "/calendar";
}

export function calendarPeriod(query: CalendarQuery, today: string) {
  const date = z.iso.date().safeParse(query.date);
  const anchor = parseDateOnly(date.success ? date.data : today);
  const view: CalendarView = query.view === "agenda" ? "agenda" : "month";
  const from = monthStart(anchor);
  const to = offsetDays(monthStart(anchor, 1), -1);
  const gridStart = monday(from);
  const gridEnd = offsetDays(monday(to), 6);
  const days: string[] = [];
  for (let day = gridStart; day <= gridEnd; day = offsetDays(day, 1)) {
    days.push(toDateOnly(day));
  }
  return {
    view,
    date: toDateOnly(anchor),
    from: toDateOnly(from),
    to: toDateOnly(to),
    previous: toDateOnly(monthStart(anchor, -1)),
    next: toDateOnly(monthStart(anchor, 1)),
    label: monthLabel.format(from),
    days,
  };
}

export type CalendarPeriod = ReturnType<typeof calendarPeriod>;
