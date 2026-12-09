import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDate, parseDateOnly } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { CalendarItem, CalendarKind } from "@/lib/api-types/calendar";
import { cn } from "@/lib/utils";
import { WEEKDAYS, type CalendarPeriod, type CalendarView } from "./calendar-dates";

const KINDS: Record<CalendarKind, { label: string; color: string }> = {
  REPORT_DUE: { label: "Donor deadline", color: "bg-amber-100 text-amber-900" },
  INSTALMENT: { label: "Grant instalment", color: "bg-emerald-100 text-emerald-900" },
  MILESTONE: { label: "Milestone", color: "bg-teal-100 text-teal-900" },
  TASK: { label: "Task", color: "bg-blue-100 text-blue-900" },
  ACTIVITY: { label: "Activity", color: "bg-violet-100 text-violet-900" },
};
const REPORT_KINDS: CalendarKind[] = ["REPORT_DUE", "INSTALMENT"];
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function calendarHref(reportOnly: boolean, date: string | undefined, view: CalendarView) {
  const path = reportOnly ? "/report-calendar" : "/calendar";
  const search = new URLSearchParams();
  if (date) search.set("date", date);
  if (view === "week") search.set("view", view);
  return search.size ? `${path}?${search}` : path;
}

export function CalendarControls({ period, reportOnly }: { period: CalendarPeriod; reportOnly: boolean }) {
  const { date, label, next, previous, view } = period;
  const iconButton = buttonVariants({ variant: "outline", size: "icon", className: "size-10 border-stone-300 shadow-none" });
  return (
    <Card className="border-stone-300 bg-stone-50 p-4 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="calendar-period" className="text-lg font-semibold tracking-tight text-slate-900">{label}</h2>
        <nav aria-label="Calendar controls" className="flex flex-wrap items-center gap-2">
          <Link href={calendarHref(reportOnly, previous, view)} aria-label={`Previous ${view}`} className={iconButton}>
            <ChevronLeft aria-hidden="true" />
          </Link>
          <Link href={calendarHref(reportOnly, undefined, view)} className={buttonVariants({ variant: "outline", className: "border-stone-300 shadow-none" })}>
            Today
          </Link>
          <Link href={calendarHref(reportOnly, next, view)} aria-label={`Next ${view}`} className={iconButton}>
            <ChevronRight aria-hidden="true" />
          </Link>
          {reportOnly ? null : (
            <div className="flex rounded-lg border border-stone-300 bg-white p-0.5">
              {(["month", "week"] as const).map((option) => (
                <Link
                  key={option}
                  href={calendarHref(reportOnly, date, option)}
                  aria-current={view === option ? "page" : undefined}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className: cn("capitalize", view === option && "bg-emerald-100 text-emerald-950 hover:bg-emerald-100"),
                  })}
                >
                  {option}
                </Link>
              ))}
            </div>
          )}
        </nav>
      </div>
    </Card>
  );
}

function eventKey(item: CalendarItem) {
  return `${item.kind}-${item.projectId}-${item.id}`;
}

function CalendarGrid({
  period,
  today,
  byDate,
}: {
  period: CalendarPeriod;
  today: string;
  byDate: Map<string, CalendarItem[]>;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-stone-300">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Calendar for {period.label}</caption>
        <thead>
          <tr className="bg-stone-100">
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" className="px-0.5 py-2 text-center text-xs font-semibold text-slate-700">
                <span className="sr-only">{day}</span>
                <span aria-hidden="true">{day.slice(0, 3)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: period.days.length / 7 }, (_, week) => (
            <tr key={period.days[week * 7]} className="divide-x divide-stone-200 border-t border-stone-200">
              {period.days.slice(week * 7, week * 7 + 7).map((date) => {
                const visible = date >= period.from && date <= period.to;
                const items = byDate.get(date) ?? [];
                const dateLabel = formatDate(date);
                const dateNumber = Number(date.slice(-2));
                return (
                  <td
                    key={date}
                    className={cn(
                      "h-12 align-top p-0.5 md:h-24 md:p-1.5",
                      !visible && "bg-stone-50 text-slate-500",
                      date === today && "bg-emerald-50",
                    )}
                  >
                    <time dateTime={date} aria-current={date === today ? "date" : undefined} className="sr-only">
                      {dateLabel}
                    </time>
                    {items.length ? (
                      <a
                        href={`#events-${date}`}
                        aria-label={`${dateLabel}, ${items.length} ${items.length === 1 ? "event" : "events"}`}
                        className="flex min-h-11 flex-col items-center justify-center gap-1 rounded text-xs font-semibold tabular-nums hover:bg-stone-100 focus-visible:-outline-offset-2 md:hidden"
                      >
                        <span>{dateNumber}</span>
                        <span aria-hidden="true" className="flex gap-0.5">
                          {[...new Set(items.map((item) => item.kind))].map((kind) => (
                            <span key={kind} className={cn("size-1 rounded-full", KINDS[kind].color, "bg-current!")} />
                          ))}
                        </span>
                      </a>
                    ) : null}
                    <span aria-hidden="true" className={cn("py-1 text-center text-xs tabular-nums md:px-1 md:text-left", items.length ? "hidden md:block" : "block")}>
                      {dateNumber}
                    </span>
                    <ul className="hidden space-y-1 md:block">
                      {items.map((item) => (
                        <li key={eventKey(item)}>
                          <Link
                            href={item.href}
                            title={item.title}
                            className={cn("block truncate rounded px-1 py-1 text-xs font-medium underline-offset-2 hover:underline focus-visible:-outline-offset-2", KINDS[item.kind].color)}
                          >
                            <span className="sr-only">{KINDS[item.kind].label} · </span>{item.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CalendarSchedule({
  period,
  today,
  items,
  reportOnly,
}: {
  period: CalendarPeriod;
  today: string;
  items: CalendarItem[];
  reportOnly: boolean;
}) {
  const byDate = new Map<string, CalendarItem[]>();
  const kinds = reportOnly ? REPORT_KINDS : (Object.keys(KINDS) as CalendarKind[]);
  for (const item of items) {
    const date = item.date.slice(0, 10);
    if (!kinds.includes(item.kind) || date < period.from || date > period.to) continue;
    const bucket = byDate.get(date) ?? [];
    bucket.push(item);
    byDate.set(date, bucket);
  }
  const eventDays = [...byDate.entries()].sort(([left], [right]) => left.localeCompare(right));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="min-w-0 border-stone-300 p-3 shadow-none sm:p-5">
        <ul aria-label="Calendar legend" className="mb-4 flex flex-wrap gap-1.5">
          {kinds.map((kind) => (
            <li key={kind}>
              <Badge variant="outline" className={cn("ring-0", KINDS[kind].color)}>{KINDS[kind].label}</Badge>
            </li>
          ))}
        </ul>
        <CalendarGrid period={period} today={today} byDate={byDate} />
      </Card>
      <Card className="min-w-0 border-stone-300 shadow-none">
        <CardHeader>
          <CardTitle>{reportOnly ? "Reporting deadlines and instalments" : "Scheduled events"}</CardTitle>
        </CardHeader>
        <CardContent>
          {eventDays.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Nothing scheduled" description={`There are no events for this ${period.view}.`} />
          ) : (
            <ol className="divide-y divide-stone-200">
              {eventDays.map(([date, events]) => (
                <li key={date} id={`events-${date}`} tabIndex={-1} className="grid scroll-mt-20 grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-3 first:pt-0 last:pb-0">
                  <time dateTime={date} className="self-start rounded bg-stone-100 px-1 py-1 text-center text-xs font-semibold tabular-nums text-slate-800">
                    {shortDate.format(parseDateOnly(date))}
                  </time>
                  <ul className="space-y-3">
                    {events.map((item) => (
                      <li key={eventKey(item)} className="space-y-1 break-words">
                        <Link href={item.href} className="text-sm font-semibold text-emerald-950 underline-offset-4 hover:underline">
                          {item.title}
                        </Link>
                        <p className="text-sm text-slate-600">{item.projectName}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={cn("ring-0", KINDS[item.kind].color)}>{KINDS[item.kind].label}</Badge>
                          {item.status ? <Badge variant="secondary" className="capitalize">{item.status.replaceAll("_", " ").toLowerCase()}</Badge> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
