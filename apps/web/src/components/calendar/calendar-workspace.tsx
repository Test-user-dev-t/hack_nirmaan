"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Flag, Landmark, List, ListChecks } from "lucide-react";
import { formatDate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { cn } from "@/lib/utils";
import { filterCalendarEvents, type CalendarEventItem } from "./calendar-events";

const TYPES = {
  milestone: { icon: Flag, label: "Milestone", plural: "Milestones", style: "bg-indigo-50 text-indigo-800" },
  activity: { icon: ListChecks, label: "Activity", plural: "Activities", style: "bg-emerald-50 text-emerald-800" },
  report_due: { icon: FileText, label: "Report due", plural: "Report dues", style: "bg-violet-50 text-violet-800" },
  instalment: { icon: Landmark, label: "Grant instalment", plural: "Grant instalments", style: "bg-amber-50 text-amber-900" },
};

const TYPE_ENTRIES = Object.entries(TYPES);

function monthDays(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
    const day = i - offset + 1;
    return day < 1 || day > count ? null : new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  });
}

function EventList({ items, showDate = false }: { items: CalendarEventItem[]; showDate?: boolean }) {
  return (
    <ul className="divide-y divide-slate-200">
      {items.map((item) => {
        const { icon: Icon, label, style } = TYPES[item.kind];
        return (
          <li key={item.id} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={style} variant="secondary"><Icon aria-hidden="true" />{label}</Badge>
                {item.statusLabel ? <Badge variant={item.tone}>{item.statusLabel}</Badge> : null}
              </div>
              <Link href={item.href} className="block break-words font-semibold text-slate-900 hover:text-indigo-700 hover:underline">
                {item.title}
              </Link>
              <p className="break-words text-sm text-slate-600">{[item.projectLabel, item.subtitle].filter(Boolean).join(" · ")}</p>
            </div>
            {showDate ? <time dateTime={item.date} className="text-sm font-medium text-slate-700">{formatDate(item.date)}</time> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function CalendarWorkspace({ events, projects, today }: {
  events: CalendarEventItem[];
  projects: { id: string; label: string }[];
  today: string;
}) {
  const [view, setView] = useState<"agenda" | "month">("agenda");
  const [kind, setKind] = useState("all");
  const [project, setProject] = useState("all");
  const initialYear = Number(today.slice(0, 4));
  const initialMonth = Number(today.slice(5, 7)) - 1;
  const [cursor, setCursor] = useState({ year: initialYear, month: initialMonth });
  const [selectedDate, setSelectedDate] = useState(today);
  const filtered = useMemo(() => filterCalendarEvents(events, kind, project), [events, kind, project]);
  const upcoming = filtered.filter((item) => item.date >= today);
  const past = filtered.filter((item) => item.date < today).reverse();
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(cursor.year, cursor.month)));
  const eventsByDay = useMemo(() => {
    const result = new Map<string, CalendarEventItem[]>();
    for (const event of filtered) {
      const items = result.get(event.date) ?? [];
      items.push(event);
      result.set(event.date, items);
    }
    return result;
  }, [filtered]);
  const dayEvents = eventsByDay.get(selectedDate) ?? [];

  function shiftMonth(by: number) {
    const date = new Date(Date.UTC(cursor.year, cursor.month + by));
    setCursor({ year: date.getUTCFullYear(), month: date.getUTCMonth() });
    setSelectedDate("");
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="w-full min-w-0 space-y-1 sm:w-64">
          <Label htmlFor="calendar-project">Project</Label>
          <NativeSelect id="calendar-project" value={project} onChange={(event) => setProject(event.target.value)}>
            <option value="all">All projects</option>
            {projects.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </NativeSelect>
        </div>
        <div className="w-full min-w-0 space-y-1 sm:w-48">
          <Label htmlFor="calendar-type">Event type</Label>
          <NativeSelect id="calendar-type" value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">All event types</option>
            {TYPE_ENTRIES.map(([id, item]) => <option key={id} value={id}>{item.plural}</option>)}
          </NativeSelect>
        </div>
        <div className="sm:ml-auto">
          <ViewSwitcher label="Calendar view" value={view} onChange={setView} options={[
            { value: "agenda", label: "Agenda", icon: List },
            { value: "month", label: "Month", icon: CalendarDays },
          ]} />
        </div>
      </Card>

      {view === "agenda" ? (
        <Card>
          <CardHeader>
            <CardTitle>Chronological schedule</CardTitle>
            <CardDescription>Upcoming dates first. Use past dates to check earlier deadlines.</CardDescription>
          </CardHeader>
          <CardContent>
            {filtered.length === 0 ? <EmptyState icon={CalendarDays} title="No deadlines match" description="Try another project or event type." /> : (
              <>
                {upcoming.length > 0 ? <EventList items={upcoming} showDate /> : <p className="text-sm text-slate-600">There are no upcoming dates for these filters.</p>}
                {past.length > 0 ? (
                  <details open={upcoming.length === 0 ? true : undefined} className="mt-4 rounded-lg border border-slate-200 p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">Past dates ({past.length})</summary>
                    <EventList items={past} showDate />
                  </details>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader actions={(
              <div className="flex items-center gap-1">
                <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft aria-hidden="true" /></Button>
                <Button size="sm" variant="outline" onClick={() => {
                  setCursor({ year: initialYear, month: initialMonth });
                  setSelectedDate(today);
                }}>Today</Button>
                <Button size="icon" variant="outline" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight aria-hidden="true" /></Button>
              </div>
            )}>
              <CardTitle aria-live="polite">{monthLabel}</CardTitle>
              <CardDescription>Choose a day to see its deadlines.</CardDescription>
            </CardHeader>
            <CardContent className="px-2 sm:px-5">
              <div className="grid grid-cols-7 gap-0.5 text-center text-xs font-medium text-slate-600 sm:gap-1" aria-hidden="true">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span className="pb-2" key={day}>{day}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5 sm:gap-1" role="group" aria-label={monthLabel}>
                {monthDays(cursor.year, cursor.month).map((date, index) => {
                  if (!date) return <div aria-hidden="true" key={`empty-${index}`} />;
                  const items = eventsByDay.get(date) ?? [];
                  return (
                    <div key={date} className="relative min-w-0">
                      <button
                        type="button"
                        aria-pressed={date === selectedDate}
                        aria-current={date === today ? "date" : undefined}
                        aria-label={`${formatDate(date)}, ${items.length} ${items.length === 1 ? "deadline" : "deadlines"}`}
                        onClick={() => setSelectedDate(date)}
                        className={cn(
                          "absolute inset-0 rounded-lg border focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-indigo-600",
                          date === selectedDate ? "border-indigo-700 bg-indigo-50" : "border-slate-200 hover:bg-slate-50",
                        )}
                      />
                      <div className="pointer-events-none relative min-w-0 px-1 py-1.5 text-xs text-slate-800 sm:min-h-24 sm:p-2" aria-hidden="true">
                        <span className={cn("inline-block px-1 font-semibold", date === today && "rounded bg-indigo-700 text-white")}>
                          {Number(date.slice(8))}
                        </span>
                        <span className="block px-1 text-slate-600 sm:hidden">{items.length > 0 ? items.length : " "}</span>
                        <div className="mt-1 hidden space-y-1 sm:block">
                          {items.slice(0, 2).map((item) => {
                            const { icon: Icon, label, style } = TYPES[item.kind];
                            return <span key={item.id} className={cn("flex items-center gap-1 rounded px-1 py-0.5", style)}>
                              <Icon className="size-3 shrink-0" /><span className="truncate">{label}</span>
                            </span>;
                          })}
                          {items.length > 2 ? <span className="block px-1 text-slate-600">+{items.length - 2} more</span> : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          {selectedDate ? (
            <Card aria-live="polite">
              <CardHeader><CardTitle>Deadlines on {formatDate(selectedDate)}</CardTitle></CardHeader>
              <CardContent>
                {dayEvents.length ? <EventList items={dayEvents} /> : <p className="text-sm text-slate-600">Nothing scheduled for this day.</p>}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
