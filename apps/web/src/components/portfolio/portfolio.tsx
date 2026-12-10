"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, LayoutGrid, Rows3, Search, SearchX, X } from "lucide-react";
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  formatDate,
  type ProjectHealth,
  type ProjectStatus,
} from "@nirman/shared";
import { cn } from "@/lib/utils";
import { daysSince, daysUntil, formatCount, initials, relativeDays } from "@/lib/format";
import { HEALTH_COLOR, HEALTH_META, HEALTH_ORDER, HealthChip } from "@/components/dashboard/health-chip";
import { ProgressRing, SegmentedBar } from "@/components/charts/figures";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export interface PortfolioRow {
  id: string;
  code: string;
  name: string;
  partners: string[];
  state: ProjectStatus;
  nextMilestoneDate: string | null;
  health: ProjectHealth;
  reason: string | null;
  latestSubmissionAt: string | null;
  /** The first target with a commitment, as a share of its own target. Never averaged. */
  mainTarget: { name: string; percent: number } | null;
  /** Program the project was made from; used to group the admin directory. */
  program?: string | null;
  /** Partnership and operations managers; used to group the admin directory. */
  managers?: string[];
}

type View = "table" | "cards" | "board";
type HealthFilter = "all" | "attention" | ProjectHealth;
type SortKey = "severity" | "name" | "updated" | "milestone";

const PAGE_SIZE = 24;
const BOARD_COLUMN_LIMIT = 12;
const VIEWS: { value: View; label: string; Icon: typeof Rows3 }[] = [
  { value: "table", label: "Table", Icon: Rows3 },
  { value: "cards", label: "Cards", Icon: LayoutGrid },
  { value: "board", label: "Board", Icon: Columns3 },
];
const SORTS: { value: SortKey; label: string }[] = [
  { value: "severity", label: "Most serious first" },
  { value: "updated", label: "Least recently updated" },
  { value: "milestone", label: "Next milestone" },
  { value: "name", label: "Name, A to Z" },
];
const SEVERITY: Record<ProjectHealth, number> = { overdue: 0, behind_plan: 1, stale: 2, on_track: 3 };
const VIEW_KEY = "nirmaan-portfolio-view";
const VIEW_EVENT = "nirmaan-portfolio-view";

/** The last view someone picked, remembered on this device. */
function subscribeView(onChange: () => void): () => void {
  window.addEventListener(VIEW_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(VIEW_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function matchesHealth(row: PortfolioRow, filter: HealthFilter): boolean {
  if (filter === "all") return true;
  if (filter === "attention") return row.health !== "on_track";
  return row.health === filter;
}

function compare(sort: SortKey): (a: PortfolioRow, b: PortfolioRow) => number {
  const byName = (a: PortfolioRow, b: PortfolioRow) => a.name.localeCompare(b.name);
  switch (sort) {
    case "name":
      return byName;
    case "updated":
      return (a, b) => (a.latestSubmissionAt ?? "").localeCompare(b.latestSubmissionAt ?? "") || byName(a, b);
    case "milestone":
      return (a, b) => (a.nextMilestoneDate ?? "9999").localeCompare(b.nextMilestoneDate ?? "9999") || byName(a, b);
    default:
      return (a, b) => SEVERITY[a.health] - SEVERITY[b.health] || (a.latestSubmissionAt ?? "").localeCompare(b.latestSubmissionAt ?? "") || byName(a, b);
  }
}

function readEnum<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/**
 * The project portfolio: search, filters with counts, sort, three views and pages. Everything is in
 * the address, so a filtered view can be bookmarked or shared and the back button works.
 */
export function Portfolio({ rows, today }: { rows: PortfolioRow[]; today: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const healthFilter = readEnum<HealthFilter>(params.get("health"), ["all", "attention", ...HEALTH_ORDER], "all");
  const stateFilter = readEnum<"all" | ProjectStatus>(params.get("state"), ["all", ...PROJECT_STATUSES], "all");
  const sort = readEnum<SortKey>(params.get("sort"), ["severity", "name", "updated", "milestone"], "severity");
  const urlView = params.get("view");
  const savedView = useSyncExternalStore(subscribeView, () => window.localStorage.getItem(VIEW_KEY), () => null);
  const view = readEnum<View>(urlView ?? savedView, ["table", "cards", "board"], "table");
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [query, setQuery] = useState(params.get("q") ?? "");

  function update(changes: Record<string, string | null>, resetPage = true): void {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "" || value === "all") next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete("page");
    const search = next.toString();
    startTransition(() => router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false }));
  }

  // Search as you type, written to the address after a short pause.
  useEffect(() => {
    const current = params.get("q") ?? "";
    if (query.trim() === current) return;
    const timer = window.setTimeout(() => update({ q: query.trim() || null }), 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text should schedule an update
  }, [query]);

  function chooseView(next: View): void {
    window.localStorage.setItem(VIEW_KEY, next);
    window.dispatchEvent(new Event(VIEW_EVENT));
    update({ view: next }, false);
  }

  const needle = (params.get("q") ?? "").toLowerCase();
  const searched = useMemo(
    () =>
      rows.filter(
        (row) =>
          (stateFilter === "all" || row.state === stateFilter) &&
          (!needle || [row.name, row.code, ...row.partners].join(" ").toLowerCase().includes(needle))
      ),
    [rows, stateFilter, needle]
  );
  const healthCounts = useMemo(() => {
    const counts: Record<HealthFilter, number> = { all: searched.length, attention: 0, overdue: 0, behind_plan: 0, stale: 0, on_track: 0 };
    for (const row of searched) {
      counts[row.health] += 1;
      if (row.health !== "on_track") counts.attention += 1;
    }
    return counts;
  }, [searched]);
  const filtered = useMemo(() => searched.filter((row) => matchesHealth(row, healthFilter)).sort(compare(sort)), [searched, healthFilter, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  const filtersOn = healthFilter !== "all" || stateFilter !== "all" || needle !== "";

  function clearFilters(): void {
    setQuery("");
    update({ health: null, state: null, q: null });
  }

  const chips: { value: HealthFilter; label: string; Icon?: typeof Rows3; text?: string }[] = [
    { value: "all", label: "All" },
    { value: "attention", label: "Need attention" },
    ...HEALTH_ORDER.map((status) => ({ value: status as HealthFilter, label: HEALTH_META[status].label, Icon: HEALTH_META[status].Icon, text: HEALTH_META[status].text })),
  ];

  return (
    <section aria-label="Projects" className="space-y-4">
      <div className="space-y-3 rounded-xl border border-line bg-surface p-3 shadow-xs sm:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search projects</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, code or partner"
              className="h-10 w-full rounded-lg border border-line-strong bg-surface pl-9 pr-9 text-sm text-ink shadow-xs placeholder:text-ink-3/80 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-ink-3">
              <span className="sr-only sm:not-sr-only">State</span>
              <select
                value={stateFilter}
                onChange={(event) => update({ state: event.target.value })}
                className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              >
                <option value="all">All states</option>
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {PROJECT_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-3">
              <span className="sr-only sm:not-sr-only">Sort</span>
              <select
                value={sort}
                onChange={(event) => update({ sort: event.target.value === "severity" ? null : event.target.value })}
                className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div role="radiogroup" aria-label="View" className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
              {VIEWS.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={view === value}
                  onClick={() => chooseView(value)}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-[color,background-color,box-shadow]",
                    view === value ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sr-only sm:hidden">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Filter by status">
          {chips.map(({ value, label, Icon, text }) => {
            const active = healthFilter === value;
            const dot = value === "all" || value === "attention" ? null : HEALTH_COLOR[value];
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => update({ health: value })}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                  active ? "border-brand bg-brand-soft font-medium text-brand-ink" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink"
                )}
              >
                {dot ? <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" /> : null}
                {Icon ? <Icon className={cn("h-3.5 w-3.5", active ? "" : text)} aria-hidden="true" /> : null}
                {label}
                <span className={cn("figures rounded-full px-1.5 text-xs", active ? "bg-surface/70" : "bg-surface-2 text-ink-3")}>
                  {formatCount(healthCounts[value])}
                </span>
              </button>
            );
          })}
        </div>
        <SegmentedBar
          label="Projects in this list by status"
          segments={[...HEALTH_ORDER].reverse().map((status) => ({ key: status, label: HEALTH_META[status].label, value: healthCounts[status], color: HEALTH_COLOR[status] }))}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-ink-3" aria-live="polite">
        <p>
          {filtered.length === 0
            ? "No projects match"
            : view === "board"
              ? `${formatCount(filtered.length)} projects`
              : `Showing ${formatCount(start + 1)}–${formatCount(start + visible.length)} of ${formatCount(filtered.length)} projects`}
        </p>
        {filtersOn ? (
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 rounded font-medium text-brand-ink hover:underline">
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          kind="no-results"
          title="No projects match"
          description="Try a different search, or clear the filters to see every project."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : view === "board" ? (
        <Board rows={filtered} today={today} />
      ) : (
        <>
          {view === "table" ? <ProjectTable rows={visible} today={today} sort={sort} onSort={(key) => update({ sort: key === "severity" ? null : key })} /> : null}
          <div className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>
            {visible.map((row) => (
              <ProjectCard key={row.id} row={row} today={today} />
            ))}
          </div>
          <Pagination page={currentPage} pages={pages} onPage={(p) => update({ page: p === 1 ? null : String(p) }, false)} />
        </>
      )}
    </section>
  );
}

/** A stable colour per partner name (colour follows the partner, never its position in a list). */
function partnerColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `var(--cat-${(hash % 8) + 1})`;
}

function PartnerStack({ partners }: { partners: string[] }) {
  if (partners.length === 0) return null;
  const shown = partners.slice(0, 3);
  return (
    <span className="flex shrink-0 -space-x-1.5" title={partners.join(", ")}>
      {shown.map((name) => (
        <span
          key={name}
          className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-ink ring-2 ring-surface"
          style={{ backgroundColor: `color-mix(in oklab, ${partnerColor(name)} 26%, var(--surface))` }}
          aria-hidden="true"
        >
          {initials(name)}
        </span>
      ))}
      {partners.length > shown.length ? (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-3 text-[10px] font-semibold text-ink-2 ring-2 ring-surface" aria-hidden="true">
          +{partners.length - shown.length}
        </span>
      ) : null}
    </span>
  );
}

function freshnessColor(days: number | null): string {
  if (days === null) return "var(--line-strong)";
  if (days <= 7) return "var(--ok)";
  if (days <= 14) return "var(--seq-2)";
  if (days <= 30) return "var(--quiet)";
  return "var(--warn)";
}

/** How long ago the last approved update came in: a dot for a glance, words for the meaning. */
function LastUpdate({ row, today, className }: { row: PortfolioRow; today: string; className?: string }) {
  const days = row.latestSubmissionAt ? daysSince(row.latestSubmissionAt, today) : null;
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: freshnessColor(days) }} aria-hidden="true" />
      <span className="truncate">{row.latestSubmissionAt ? relativeDays(row.latestSubmissionAt, today) : "No update yet"}</span>
    </span>
  );
}

function MilestoneDue({ date, today }: { date: string | null; today: string }) {
  if (!date) return <span className="text-ink-3">None due</span>;
  const days = daysUntil(date, today);
  const note = days < 0 ? `${formatCount(-days)} d late` : days === 0 ? "Today" : `in ${formatCount(days)} d`;
  return (
    <span className="flex flex-col">
      <span className="figures text-ink-2">{formatDate(date)}</span>
      <span className={cn("text-xs", days < 0 ? "font-medium text-bad-ink" : days <= 14 ? "font-medium text-warn-ink" : "text-ink-3")}>{note}</span>
    </span>
  );
}

function ringColor(percent: number): string {
  return percent >= 100 ? "var(--ok)" : "var(--brand)";
}

function TargetCell({ target }: { target: PortfolioRow["mainTarget"] }) {
  if (!target) return <span className="text-xs text-ink-3">No target set</span>;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProgressRing percent={target.percent} size={36} color={ringColor(target.percent)} label={`${target.name}: ${Math.round(target.percent)}% of target`} />
      <div className="min-w-0">
        <p className="truncate text-sm text-ink-2" title={target.name}>
          {target.name}
        </p>
        <p className="figures text-xs text-ink-3">{Math.round(target.percent)}% of target</p>
      </div>
    </div>
  );
}

function SortHeader({ label, sortKey, sort, onSort, className }: { label: string; sortKey: SortKey; sort: SortKey; onSort: (key: SortKey) => void; className?: string }) {
  const active = sort === sortKey;
  return (
    <th scope="col" aria-sort={active ? "ascending" : "none"} className={cn("px-4 py-2.5 text-left first:pl-5", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn("inline-flex items-center gap-1 rounded text-xs font-medium uppercase tracking-wide", active ? "text-ink" : "text-ink-3 hover:text-ink")}
      >
        {label}
        {active ? <ArrowDown className="h-3 w-3" aria-hidden="true" /> : <ArrowUp className="h-3 w-3 opacity-0" aria-hidden="true" />}
      </button>
    </th>
  );
}

/** Desktop table. Phones get the card list instead, so nothing scrolls sideways. */
function ProjectTable({ rows, today, sort, onSort }: { rows: PortfolioRow[]; today: string; sort: SortKey; onSort: (key: SortKey) => void }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border border-line bg-surface shadow-xs md:block">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">Projects</caption>
        <colgroup>
          <col className="w-[33%]" />
          <col className="w-[17%]" />
          <col className="hidden w-[21%] lg:table-column" />
          <col className="w-[15%]" />
          <col className="w-[14%]" />
        </colgroup>
        <thead className="border-b border-line bg-surface-2">
          <tr>
            <SortHeader label="Project" sortKey="name" sort={sort} onSort={onSort} />
            <SortHeader label="Status" sortKey="severity" sort={sort} onSort={onSort} />
            <th scope="col" className="hidden px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-ink-3 lg:table-cell">
              Main target
            </th>
            <SortHeader label="Last update" sortKey="updated" sort={sort} onSort={onSort} />
            <SortHeader label="Next milestone" sortKey="milestone" sort={sort} onSort={onSort} className="last:pr-5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.id} className="group relative transition-colors hover:bg-surface-2/70">
              <td className="relative py-3 pl-5 pr-4 align-middle">
                <span className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: HEALTH_COLOR[row.health] }} aria-hidden="true" />
                <div className="flex min-w-0 items-center gap-3">
                  <PartnerStack partners={row.partners} />
                  <div className="min-w-0">
                    <Link
                      href={`/projects/${row.id}`}
                      className="block truncate font-medium text-ink after:absolute after:inset-0 group-hover:text-brand-ink"
                      title={row.name}
                    >
                      {row.name}
                    </Link>
                    <span className="mt-0.5 block truncate text-xs text-ink-3" title={row.partners.join(", ")}>
                      <span className="figures">{row.code}</span>
                      {row.partners.length ? ` · ${row.partners.join(", ")}` : ""}
                    </span>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 align-middle">
                <HealthChip status={row.health} />
                {row.reason ? (
                  <span className="mt-1 block truncate text-xs text-ink-3" title={row.reason}>
                    {row.reason}
                  </span>
                ) : null}
              </td>
              <td className="hidden px-4 py-3 align-middle lg:table-cell">
                <TargetCell target={row.mainTarget} />
              </td>
              <td className="px-4 py-3 align-middle text-ink-2">
                <LastUpdate row={row} today={today} className="max-w-full" />
              </td>
              <td className="px-4 py-3 pr-5 align-middle">
                <MilestoneDue date={row.nextMilestoneDate} today={today} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProjectCard({ row, today, compact = false }: { row: PortfolioRow; today: string; compact?: boolean }) {
  return (
    <Link
      href={`/projects/${row.id}`}
      className="group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-line bg-surface p-4 pl-5 shadow-xs transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-line-strong hover:shadow-md"
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: HEALTH_COLOR[row.health] }} aria-hidden="true" />
      <div className="flex items-start justify-between gap-2">
        <HealthChip status={row.health} />
        {!compact ? <ProjectStatusBadge status={row.state} label={PROJECT_STATUS_LABELS[row.state]} /> : <PartnerStack partners={row.partners} />}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-2 font-medium leading-snug text-ink group-hover:text-brand-ink" title={row.name}>
          {row.name}
        </p>
        <p className="mt-1 truncate text-xs text-ink-3" title={row.partners.join(", ")}>
          <span className="figures">{row.code}</span>
          {row.partners.length ? ` · ${row.partners.join(", ")}` : ""}
        </p>
      </div>
      {row.reason && !compact ? <p className="line-clamp-2 text-sm text-ink-3">{row.reason}</p> : null}
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
        <TargetCell target={row.mainTarget} />
        {!compact ? <PartnerStack partners={row.partners} /> : null}
      </div>
      <div className="flex items-center justify-between gap-3 text-xs text-ink-3">
        <LastUpdate row={row} today={today} className="min-w-0" />
        {row.nextMilestoneDate ? (
          <span className={cn("shrink-0", daysUntil(row.nextMilestoneDate, today) < 0 && "font-medium text-bad-ink")}>
            {daysUntil(row.nextMilestoneDate, today) < 0 ? `Milestone ${formatCount(-daysUntil(row.nextMilestoneDate, today))} d late` : `Next ${formatDate(row.nextMilestoneDate)}`}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/** Columns by status, most serious on the left. Each column shows its first few and can expand. */
function Board({ rows, today }: { rows: PortfolioRow[]; today: string }) {
  return (
    <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-4 xl:overflow-visible">
      {HEALTH_ORDER.map((status) => (
        <BoardColumn key={status} status={status} rows={rows.filter((row) => row.health === status)} today={today} />
      ))}
    </div>
  );
}

function BoardColumn({ status, rows, today }: { status: ProjectHealth; rows: PortfolioRow[]; today: string }) {
  const [expanded, setExpanded] = useState(false);
  const { Icon, label, text } = HEALTH_META[status];
  const shown = expanded ? rows : rows.slice(0, BOARD_COLUMN_LIMIT);
  return (
    <section
      aria-label={`${label}, ${rows.length} projects`}
      className="flex w-[85vw] max-w-sm shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-line bg-surface-2/60 sm:w-80 xl:w-auto xl:max-w-none"
    >
      <span className="h-1 w-full" style={{ backgroundColor: HEALTH_COLOR[status] }} aria-hidden="true" />
      <header className="flex items-center gap-2 px-4 py-3">
        <Icon className={cn("h-4 w-4", text)} aria-hidden="true" />
        <h3 className="flex-1 text-sm font-semibold text-ink">{label}</h3>
        <span className="figures rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2 ring-1 ring-line">{formatCount(rows.length)}</span>
      </header>
      <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
        {rows.length === 0 ? <p className="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-sm text-ink-3">None</p> : null}
        {shown.map((row) => (
          <ProjectCard key={row.id} row={row} today={today} compact />
        ))}
        {rows.length > BOARD_COLUMN_LIMIT ? (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="rounded-lg py-2 text-sm font-medium text-brand-ink hover:bg-surface">
            {expanded ? "Show fewer" : `Show ${formatCount(rows.length - BOARD_COLUMN_LIMIT)} more`}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function pageList(page: number, pages: number): (number | "gap")[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  const list: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) list.push("gap");
    list.push(p);
  });
  return list;
}

function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }): ReactNode {
  if (pages <= 1) return null;
  const go = (p: number) => {
    onPage(p);
    document.getElementById("main")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const item = "flex h-10 min-w-10 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors";
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-1 pt-2">
      <button type="button" onClick={() => go(page - 1)} disabled={page === 1} className={cn(item, "gap-1 text-ink-2 hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40")}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Previous</span>
        <span className="sr-only sm:hidden">Previous page</span>
      </button>
      {pageList(page, pages).map((p, i) =>
        p === "gap" ? (
          <span key={`gap-${i}`} className="px-1 text-ink-3" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => go(p)}
            aria-current={p === page ? "page" : undefined}
            aria-label={`Page ${p}`}
            className={cn(item, "figures", p === page ? "bg-brand text-on-brand" : "text-ink-2 hover:bg-surface-2")}
          >
            {p}
          </button>
        )
      )}
      <button type="button" onClick={() => go(page + 1)} disabled={page === pages} className={cn(item, "gap-1 text-ink-2 hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40")}>
        <span className="hidden sm:inline">Next</span>
        <span className="sr-only sm:hidden">Next page</span>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
