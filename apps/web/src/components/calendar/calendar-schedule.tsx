import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDate, parseDateOnly } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CalendarItem, CalendarKind } from "@/lib/api-types/calendar";
import { cn } from "@/lib/utils";
import { CALENDAR_KINDS, WEEKDAYS, calendarHref, type CalendarFilters, type CalendarPeriod } from "./calendar-dates";
import styles from "./calendar.module.css";

const KINDS: Record<CalendarKind, { label: string; plural: string }> = {
  REPORT_DUE: { label: "Donor deadline", plural: "Report dues" },
  INSTALMENT: { label: "Grant instalment", plural: "Grant instalments" },
  MILESTONE: { label: "Milestone", plural: "Milestones" },
  TASK: { label: "Task", plural: "Tasks" },
  ACTIVITY: { label: "Activity", plural: "Activities" },
};

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const outline = "border-(--calendar-outline)";
const divider = "divide-(--calendar-outline)";
const control = cn(styles.control, "min-h-10 motion-reduce:transition-none motion-reduce:active:scale-100");

export function CalendarControls({ period, filters }: { period: CalendarPeriod; filters: CalendarFilters }) {
  const { date, label, next, previous, view } = period;
  const iconButton = buttonVariants({ variant: "outline", size: "icon", className: cn(control, "size-10") });
  return (
    <Card className={cn(styles.card, "p-4")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="calendar-period" className="text-lg font-semibold tracking-tight">{label}</h2>
        <nav aria-label="Calendar controls" className="flex flex-wrap items-center gap-2">
          <Link href={calendarHref({ ...filters, date: previous, view })} aria-label="Previous month" className={iconButton}>
            <ChevronLeft aria-hidden="true" />
          </Link>
          <Link href={calendarHref({ ...filters, view })} className={buttonVariants({ variant: "outline", className: control })}>
            Today
          </Link>
          <Link href={calendarHref({ ...filters, date: next, view })} aria-label="Next month" className={iconButton}>
            <ChevronRight aria-hidden="true" />
          </Link>
          <div role="group" aria-label="Calendar view" className={cn("flex rounded-lg border p-0.5", outline)}>
            {([["month", "Month"], ["agenda", "Agenda"]] as const).map(([option, label]) => (
              <Link
                key={option}
                href={calendarHref({ ...filters, date, view: option })}
                aria-current={view === option ? "page" : undefined}
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: cn(control, view === option && "font-semibold underline underline-offset-4"),
                })}
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </Card>
  );
}

function FilterChips({ label, options }: {
  label: string;
  options: { label: string; href: string; active: boolean }[];
}) {
  return (
    <div className="space-y-1.5" role="group" aria-label={label}>
      <p aria-hidden="true" className={cn("text-sm font-medium", styles.mutedText)}>{label}</p>
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => (
          <li key={option.href} className="min-w-0 max-w-full">
            <Link
              href={option.href}
              aria-current={option.active ? "true" : undefined}
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: cn(control, "h-auto max-w-full rounded-full py-1.5 text-left break-words whitespace-normal",
                  option.active && "font-semibold underline underline-offset-4"),
              })}
            >
              <span className="min-w-0">{option.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CalendarFilterPanel({ period, filters, items, canSeeInstalments }: {
  period: CalendarPeriod;
  filters: CalendarFilters;
  items: CalendarItem[];
  canSeeInstalments: boolean;
}) {
  const { date, view } = period;
  const kinds = CALENDAR_KINDS.filter((kind) => kind !== "INSTALMENT" || canSeeInstalments);
  const projects = new Map(items.map(({ projectId, projectName }) => [projectId, projectName]));
  if (filters.projectId && !projects.has(filters.projectId)) projects.set(filters.projectId, "Selected project");
  const projectOptions = [...projects.entries()].sort(([, a], [, b]) => a.localeCompare(b));

  return (
    <Card className={cn(styles.card, "space-y-3 p-4")}>
      <FilterChips label="Event type" options={[
        { label: "All types", href: calendarHref({ ...filters, date, view, type: undefined }), active: !filters.type },
        ...kinds.map((type) => ({
          label: KINDS[type].plural,
          href: calendarHref({ ...filters, date, view, type }),
          active: filters.type === type,
        })),
      ]} />
      <FilterChips label="Project" options={[
        { label: "All projects", href: calendarHref({ ...filters, date, view, projectId: undefined }), active: !filters.projectId },
        ...projectOptions.map(([projectId, label]) => ({
          label,
          href: calendarHref({ ...filters, date, view, projectId }),
          active: filters.projectId === projectId,
        })),
      ]} />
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
    <div role="table" aria-labelledby="calendar-period" className={cn("overflow-hidden rounded-lg border", outline)}>
      <div role="row" className={cn("grid grid-cols-7", styles.mutedSurface)}>
        {WEEKDAYS.map((day) => (
          <div key={day} role="columnheader" className="px-0.5 py-2 text-center text-xs font-semibold">
            <span className="sr-only">{day}</span>
            <span aria-hidden="true">{day.slice(0, 3)}</span>
          </div>
        ))}
      </div>
      {Array.from({ length: period.days.length / 7 }, (_, week) => (
        <div key={period.days[week * 7]} role="row" className={cn("grid grid-cols-7 divide-x border-t", outline, divider)}>
          {period.days.slice(week * 7, week * 7 + 7).map((date) => {
            const visible = date >= period.from && date <= period.to;
            const items = byDate.get(date) ?? [];
            const dateLabel = formatDate(date);
            const dateNumber = Number(date.slice(-2));
            return (
              <div key={date} role="cell" className={cn(
                "min-h-12 min-w-0 p-0.5 md:min-h-24 md:p-1.5",
                !visible && styles.mutedText,
                date === today && styles.mutedSurface,
              )}>
                <time dateTime={date} aria-current={date === today ? "date" : undefined} className="sr-only">
                  {dateLabel}
                </time>
                {items.length ? (
                  <a
                    href={`#events-${date}`}
                    aria-label={`${dateLabel}, ${items.length} ${items.length === 1 ? "event" : "events"}`}
                    className="flex min-h-11 flex-col items-center justify-center gap-1 rounded text-xs font-semibold tabular-nums hover:underline focus-visible:-outline-offset-2 focus-visible:outline-current md:hidden"
                  >
                    <span>{dateNumber}</span>
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                  </a>
                ) : null}
                <span aria-hidden="true" className={cn(
                  "py-1 text-center text-xs tabular-nums md:px-1 md:text-left",
                  items.length ? "hidden md:block" : "block",
                  date === today && "font-bold underline underline-offset-2",
                )}>
                  {dateNumber}
                </span>
                {items.length ? (
                  <ul className="hidden space-y-1 md:block">
                    {items.map((item) => (
                      <li key={eventKey(item)}>
                        <Link
                          href={item.href}
                          title={item.title}
                          className={cn("block truncate rounded px-1 py-1 text-xs font-medium underline-offset-2 hover:underline focus-visible:-outline-offset-2 focus-visible:outline-current", styles.mutedSurface)}
                        >
                          <span className="sr-only">{KINDS[item.kind].label} · </span>{item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function AgendaEvent({ item, canStartReport }: { item: CalendarItem; canStartReport: boolean }) {
  const status = item.status.toLowerCase();
  const statusText = status === "todo" ? "to do" : status.replaceAll("_", " ");
  const showStartReport = canStartReport && item.kind === "REPORT_DUE" && ["upcoming", "due_soon", "overdue"].includes(status);
  return (
    <li className="space-y-1 break-words">
      <Link href={item.href} className="text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-current">
        {item.title}
      </Link>
      <p className={cn("text-sm", styles.mutedText)}>{item.projectName}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className={cn(styles.mutedSurface, "ring-0")}>{KINDS[item.kind].label}</Badge>
        {status ? (
          <Badge variant="outline" className={cn(styles.card, "border ring-0", status === "overdue" && "font-semibold")}>
            {statusText.charAt(0).toUpperCase() + statusText.slice(1)}
          </Badge>
        ) : null}
      </div>
      {showStartReport ? (
        <Link
          href={`/projects/${encodeURIComponent(item.projectId)}/reports#generate-report`}
          aria-label={`Start report: ${item.title}, ${item.projectName}`}
          className="inline-flex min-h-8 items-center text-sm font-medium underline underline-offset-4 focus-visible:outline-current"
        >
          Start report
        </Link>
      ) : null}
    </li>
  );
}

export function CalendarSchedule({
  period,
  today,
  items,
  filters,
  canStartReport,
  canSeeInstalments,
}: {
  period: CalendarPeriod;
  today: string;
  items: CalendarItem[];
  filters: CalendarFilters;
  canStartReport: boolean;
  canSeeInstalments: boolean;
}) {
  const byDate = new Map<string, CalendarItem[]>();
  for (const item of items) {
    if (filters.type && item.kind !== filters.type) continue;
    if (filters.projectId && item.projectId !== filters.projectId) continue;
    const events = byDate.get(item.date) ?? [];
    events.push(item);
    byDate.set(item.date, events);
  }
  const eventDays = [...byDate.entries()].sort(([left], [right]) => left.localeCompare(right));

  return (
    <>
      <CalendarFilterPanel period={period} filters={filters} items={items} canSeeInstalments={canSeeInstalments} />
      <div className={cn("grid items-start gap-6", period.view === "month" && "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
        {period.view === "month" ? (
          <Card className={cn(styles.card, "min-w-0 p-2 sm:p-4")}>
            <CalendarGrid period={period} today={today} byDate={byDate} />
          </Card>
        ) : null}
        <Card className={cn(styles.card, "min-w-0")}>
          <CardHeader>
            <CardTitle className="text-inherit">Scheduled events</CardTitle>
          </CardHeader>
          <CardContent>
            {eventDays.length === 0 ? (
              <div className={cn("rounded-lg border border-dashed p-6 text-center text-sm", styles.mutedSurface, outline)}>
                <CalendarDays className="mx-auto mb-2 size-5" aria-hidden="true" />
                <p className="font-semibold">Nothing scheduled</p>
                <p className={cn("mt-1", styles.mutedText)}>
                  {filters.type || filters.projectId ? "No events match these filters this month." : "There are no events this month."}
                </p>
              </div>
            ) : (
              <ol aria-label="Scheduled events" className={cn("divide-y", divider)}>
                {eventDays.map(([date, events]) => (
                  <li key={date} id={`events-${date}`} tabIndex={-1} className="grid scroll-mt-20 grid-cols-[2.75rem_minmax(0,1fr)] gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[3.5rem_minmax(0,1fr)]">
                    <time dateTime={date} className={cn("self-start rounded px-1 py-1 text-center text-xs font-semibold tabular-nums", styles.mutedSurface)}>
                      {shortDate.format(parseDateOnly(date))}
                    </time>
                    <ul className="min-w-0 space-y-3">
                      {events.map((item) => <AgendaEvent key={eventKey(item)} item={item} canStartReport={canStartReport} />)}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
