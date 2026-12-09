import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, FileText, Flag, Wallet, Activity, type LucideIcon } from "lucide-react";
import { formatDate, parseDateOnly } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { CalendarItem, CalendarKind } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { WEEKDAYS, type CalendarPeriod, type CalendarView, type CalendarQuery } from "./calendar-dates";

const KINDS: Record<CalendarKind, { label: string; icon: LucideIcon }> = {
  REPORT_DUE: { label: "Report deadlines", icon: FileText },
  INSTALMENT: { label: "Grant instalments", icon: Wallet },
  MILESTONE: { label: "Milestones", icon: Flag },
  TASK: { label: "Tasks", icon: ClipboardList },
  ACTIVITY: { label: "Activities", icon: Activity },
};

const eventKinds = Object.keys(KINDS) as CalendarKind[];
const eventStyle = (kind: CalendarKind) => kind === "REPORT_DUE"
  ? "bg-nirmaan-yellow text-indigo-950"
  : "bg-indigo-50 text-indigo-700";

export function parseCalendarKind(value: CalendarQuery["type"], showInstalments: boolean): CalendarKind | undefined {
  return eventKinds.find((kind) => kind === value && (showInstalments || kind !== "INSTALMENT"));
}

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function calendarHref(date: string | undefined, view: CalendarView, type?: CalendarKind) {
  const search = new URLSearchParams();
  if (date) search.set("date", date);
  if (view === "week") search.set("view", view);
  if (type) search.set("type", type);
  return search.size ? `/calendar?${search}` : "/calendar";
}

export function CalendarControls({ period, type, showInstalments }: {
  period: CalendarPeriod;
  type: CalendarKind | undefined;
  showInstalments: boolean;
}) {
  const { date, label, next, previous, view } = period;
  const iconButton = buttonVariants({ variant: "outline", size: "icon", className: "size-10 border-slate-300 shadow-none" });
  return (
    <Card className="border-slate-300 bg-slate-50 p-4 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="calendar-period" className="text-lg font-semibold tracking-tight text-slate-900">{label}</h2>
        <nav aria-label="Calendar controls" className="flex flex-wrap items-center gap-2">
          <Link href={calendarHref(previous, view, type)} aria-label={`Previous ${view}`} className={iconButton}>
            <ChevronLeft aria-hidden="true" />
          </Link>
          <Link href={calendarHref(undefined, view, type)} className={buttonVariants({ variant: "outline", className: "border-slate-300 shadow-none" })}>
            Today
          </Link>
          <Link href={calendarHref(next, view, type)} aria-label={`Next ${view}`} className={iconButton}>
            <ChevronRight aria-hidden="true" />
          </Link>
            <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
              {(["month", "week"] as const).map((option) => (
                <Link
                  key={option}
                  href={calendarHref(date, option, type)}
                  aria-current={view === option ? "page" : undefined}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "sm",
                    className: cn("capitalize", view === option && "bg-indigo-100 text-indigo-950 hover:bg-indigo-100"),
                  })}
                >
                  {option}
                </Link>
              ))}
            </div>
        </nav>
      </div>
      <nav aria-label="Filter calendar events" className="mt-3 flex flex-wrap gap-2">
        {[undefined, ...eventKinds.filter((kind) => showInstalments || kind !== "INSTALMENT")].map((kind) => {
          const Icon = kind ? KINDS[kind].icon : CalendarDays;
          const active = type === kind;
          return (
            <Link key={kind ?? "all"} href={calendarHref(date, view, kind)}
              aria-current={active ? "true" : undefined}
              className={buttonVariants({ variant: active ? "default" : "outline", size: "sm", className: cn("rounded-full", active && "border-b-2 border-nirmaan-yellow") })}>
              <Icon aria-hidden="true" />
              {kind ? KINDS[kind].label : "All events"}
            </Link>
          );
        })}
      </nav>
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
    <div role="table" aria-labelledby="calendar-period" className="overflow-hidden rounded-lg border border-slate-300">
      <div role="row" className="grid grid-cols-7 bg-slate-100">
        {WEEKDAYS.map((day) => (
          <div key={day} role="columnheader" className="px-0.5 py-2 text-center text-xs font-semibold text-slate-700">
            <span className="sr-only">{day}</span>
            <span aria-hidden="true">{day.slice(0, 3)}</span>
          </div>
        ))}
      </div>
      {Array.from({ length: period.days.length / 7 }, (_, week) => (
        <div key={period.days[week * 7]} role="row" className="grid grid-cols-7 divide-x divide-slate-200 border-t border-slate-200">
          {period.days.slice(week * 7, week * 7 + 7).map((date) => {
            const visible = date >= period.from && date <= period.to;
            const items = byDate.get(date) ?? [];
            const dateLabel = formatDate(date);
            const dateNumber = Number(date.slice(-2));
            return (
              <div
                key={date}
                role="cell"
                className={cn(
                  "min-h-12 min-w-0 p-0.5 md:min-h-24 md:p-1.5",
                  !visible && "bg-slate-50 text-slate-500",
                  date === today && "bg-indigo-50",
                )}
              >
                <time dateTime={date} aria-current={date === today ? "date" : undefined} className="sr-only">
                  {dateLabel}
                </time>
                {items.length ? (
                  <a
                    href={`#events-${date}`}
                    aria-label={`${dateLabel}, ${items.length} ${items.length === 1 ? "event" : "events"}`}
                    className="flex min-h-11 flex-col items-center justify-center gap-1 rounded text-xs font-semibold tabular-nums hover:bg-slate-100 focus-visible:-outline-offset-2 md:hidden"
                  >
                    <span>{dateNumber}</span>
                    <span aria-hidden="true" className="flex gap-0.5">
                      {[...new Set(items.map((item) => item.kind))].map((kind) => (
                        <span key={kind} className={cn("size-1 rounded-full", eventStyle(kind), "bg-current!")} />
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
                        className={cn("block truncate rounded px-1 py-1 text-xs font-medium underline-offset-2 hover:underline focus-visible:-outline-offset-2", eventStyle(item.kind))}
                      >
                        <span className="sr-only">{KINDS[item.kind].label} · </span>{item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function CalendarSchedule({
  period,
  today,
  items,
  type,
}: {
  period: CalendarPeriod;
  today: string;
  items: CalendarItem[];
  type: CalendarKind | undefined;
}) {
  const byDate = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const date = item.date.slice(0, 10);
    if ((type && item.kind !== type) || date < period.from || date > period.to) continue;
    const bucket = byDate.get(date) ?? [];
    bucket.push(item);
    byDate.set(date, bucket);
  }
  const eventDays = [...byDate.entries()].sort(([left], [right]) => left.localeCompare(right));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="min-w-0 border-slate-300 p-3 shadow-none sm:p-5">
        <CalendarGrid period={period} today={today} byDate={byDate} />
      </Card>
      <Card className="min-w-0 border-slate-300 shadow-none">
        <CardHeader>
          <CardTitle>{type ? KINDS[type].label : "Scheduled events"}</CardTitle>
        </CardHeader>
        <CardContent>
          {eventDays.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Nothing scheduled" description={`There are no events for this ${period.view}.`} />
          ) : (
            <ol className="divide-y divide-slate-200">
              {eventDays.map(([date, events]) => (
                <li key={date} id={`events-${date}`} tabIndex={-1} className="grid scroll-mt-20 grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-3 first:pt-0 last:pb-0">
                  <time dateTime={date} className="self-start rounded bg-slate-100 px-1 py-1 text-center text-xs font-semibold tabular-nums text-slate-800">
                    {shortDate.format(parseDateOnly(date))}
                  </time>
                  <ul className="space-y-3">
                    {events.map((item) => (
                      <li key={eventKey(item)} className="space-y-1 break-words">
                        <Link href={item.href} className="text-sm font-semibold text-indigo-950 underline-offset-4 hover:underline">
                          {item.title}
                        </Link>
                        <p className="text-sm text-slate-600">{item.projectName}</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={cn("ring-0", eventStyle(item.kind))}>{KINDS[item.kind].label}</Badge>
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
