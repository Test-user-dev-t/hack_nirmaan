"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Flag, Landmark, List } from "lucide-react";
import { formatAmount, formatDate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/native-select";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { cn } from "@/lib/utils";

export type CalendarEventKind = "milestone" | "report_due" | "instalment";

export interface CalendarEventItem {
  id: string;
  kind: CalendarEventKind;
  date: string; // YYYY-MM-DD
  title: string;
  subtitle: string;
  href: string;
  projectId?: string;
  projectLabel?: string;
  statusLabel: string;
  tone: "default" | "warning" | "danger" | "success" | "info" | "secondary";
}

const KIND_ICON = {
  milestone: Flag,
  report_due: FileText,
  instalment: Landmark,
};

function monthDays(year: number, monthIndex: number): (string | null)[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const startOffset = (first.getUTCDay() + 6) % 7; // Monday-first
  const totalDays = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(startOffset).fill(null);
  for (let d = 1; d <= totalDays; d++) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * Unified Reporting, Milestone & Disbursement Schedule across projects (Agenda + Month Grid).
 */
export function CalendarWorkspace({
  events,
  projects,
  today,
}: {
  events: CalendarEventItem[];
  projects: { id: string; label: string }[];
  today: string;
}) {
  const [view, setView] = useState<"agenda" | "month">("agenda");
  const [kindFilter, setKindFilter] = useState<"all" | CalendarEventKind>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");

  const initialYear = Number(today.slice(0, 4)) || new Date().getUTCFullYear();
  const initialMonth = (Number(today.slice(5, 7)) || 1) - 1;
  const [cursor, setCursor] = useState({ year: initialYear, month: initialMonth });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return events
      .filter((e) => (kindFilter === "all" ? true : e.kind === kindFilter))
      .filter((e) => (projectFilter === "all" ? true : e.projectId === projectFilter))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events, kindFilter, projectFilter]);

  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(cursor.year, cursor.month, 1)));

  const cells = useMemo(() => monthDays(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of filtered) {
      if (!ev.date.startsWith(monthPrefix)) continue;
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filtered, monthPrefix]);

  function shiftMonth(delta: number): void {
    const d = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
    setSelectedDate(null);
  }

  const dayEvents = selectedDate ? filtered.filter((e) => e.date === selectedDate) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: `All (${events.length})` },
              { key: "report_due", label: "Donor reports" },
              { key: "milestone", label: "Milestones" },
              { key: "instalment", label: "Grant tranches" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setKindFilter(f.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                kindFilter === f.key
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              )}
            >
              {f.label}
            </button>
          ))}

          {projects.length > 0 ? (
            <NativeSelect
              aria-label="Filter calendar by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-8 w-52 text-xs"
            >
              <option value="all">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </NativeSelect>
          ) : null}
        </div>

        <ViewSwitcher<"agenda" | "month">
          label="Calendar view"
          value={view}
          onChange={setView}
          options={[
            { value: "agenda", label: "Agenda", icon: List, count: filtered.length },
            { value: "month", label: "Month", icon: CalendarDays },
          ]}
        />
      </div>

      {view === "agenda" ? (
        filtered.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No scheduled deadlines match"
            description="Milestones, donor report due dates, and scheduled grant tranches will appear here in date order."
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Chronological schedule</CardTitle>
              <CardDescription>Data as of {formatDate(today)} · earliest deadline first.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const Icon = KIND_ICON[item.kind];
                  return (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={item.href} className="font-medium text-slate-900 hover:text-indigo-700">
                              {item.title}
                            </Link>
                            <Badge variant={item.tone}>{item.statusLabel}</Badge>
                          </div>
                          <p className="text-xs text-slate-500">
                            {item.subtitle}
                            {item.projectLabel ? ` · ${item.projectLabel}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-slate-700 tabular-nums">
                        {formatDate(item.date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )
      ) : (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader
              actions={
                <div className="flex items-center gap-1.5">
                  <Button type="button" size="icon" variant="outline" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCursor({ year: initialYear, month: initialMonth });
                      setSelectedDate(today);
                    }}
                  >
                    Today
                  </Button>
                  <Button type="button" size="icon" variant="outline" aria-label="Next month" onClick={() => shiftMonth(1)}>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              }
            >
              <CardTitle>{monthLabel}</CardTitle>
              <CardDescription>Click any date to inspect deadlines on that day.</CardDescription>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d} className="py-1.5">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, i) => {
                  if (!day) {
                    return <div key={`empty-${i}`} className="min-h-[5.5rem] rounded-lg bg-slate-50/50" />;
                  }
                  const list = eventsByDay.get(day) ?? [];
                  const isToday = day === today;
                  const isSelected = day === selectedDate;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={cn(
                        "flex min-h-[5.5rem] flex-col items-stretch rounded-lg border p-1.5 text-left transition-colors",
                        isSelected
                          ? "border-indigo-600 bg-indigo-50/40"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-medium tabular-nums",
                          isToday ? "bg-indigo-600 text-white" : "text-slate-700"
                        )}
                      >
                        {Number(day.slice(8, 10))}
                      </span>
                      <div className="mt-1 space-y-1">
                        {list.slice(0, 2).map((ev) => (
                          <span
                            key={ev.id}
                            className={cn(
                              "block truncate rounded px-1 py-0.5 text-[10px] font-medium",
                              ev.tone === "danger"
                                ? "bg-red-50 text-red-700"
                                : ev.tone === "warning"
                                  ? "bg-amber-50 text-amber-800"
                                  : ev.tone === "success"
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-indigo-50 text-indigo-700"
                            )}
                          >
                            {ev.title}
                          </span>
                        ))}
                        {list.length > 2 ? (
                          <span className="block text-[10px] text-slate-500">+{list.length - 2} more</span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {selectedDate ? (
            <Card>
              <CardHeader>
                <CardTitle>Deadlines on {formatDate(selectedDate)}</CardTitle>
              </CardHeader>
              <CardContent>
                {dayEvents.length === 0 ? (
                  <p className="text-sm text-slate-500">Nothing scheduled for this day.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {dayEvents.map((ev) => (
                      <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <Link href={ev.href} className="font-medium text-slate-900 hover:text-indigo-700">
                            {ev.title}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {ev.subtitle}
                            {ev.projectLabel ? ` · ${ev.projectLabel}` : ""}
                          </p>
                        </div>
                        <Badge variant={ev.tone}>{ev.statusLabel}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function instalmentLabel(amount: string, currency: string): string {
  return `${currency} ${formatAmount(amount)}`;
}
