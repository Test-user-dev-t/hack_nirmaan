"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { PROJECT_STATUS_LABELS, type ProjectHealth } from "@nirman/shared";
import type { PortfolioRow } from "@/components/portfolio/portfolio";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { formatCount, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminFilter = "all" | "attention" | "on_track";
type GroupBy = "none" | "program" | "partner" | "manager" | "health";
type SortBy = "severity" | "code" | "stale";

const PAGE_SIZE = 25;
const GROUP_PAGE_SIZE = 10;
const GROUP_PREVIEW = 10;
const SEVERITY: Record<ProjectHealth, number> = { overdue: 0, behind_plan: 1, stale: 2, on_track: 3 };

const GROUP_OPTIONS: { key: GroupBy; label: string }[] = [
  { key: "none", label: "No grouping" },
  { key: "program", label: "Programme" },
  { key: "partner", label: "Funding partner" },
  { key: "manager", label: "Manager" },
  { key: "health", label: "Health" },
];

const SORT_OPTIONS: { key: SortBy; label: string }[] = [
  { key: "severity", label: "Worst first" },
  { key: "stale", label: "Longest without update" },
  { key: "code", label: "Project code" },
];

/** The groups a project falls in. A project with two partners or managers appears under each. */
function groupKeys(row: PortfolioRow, by: GroupBy): string[] {
  if (by === "program") return [row.program ?? "No programme"];
  if (by === "partner") return row.partners.length ? row.partners : ["No partner"];
  if (by === "manager") return row.managers?.length ? row.managers : ["No manager assigned"];
  if (by === "health") return [HEALTH_BADGE[row.health].label];
  return ["All"];
}

function sortRows(rows: PortfolioRow[], by: SortBy): PortfolioRow[] {
  const copy = [...rows];
  if (by === "code") return copy.sort((a, b) => a.code.localeCompare(b.code));
  if (by === "stale") {
    // No update at all counts as the oldest.
    return copy.sort((a, b) => (a.latestSubmissionAt ?? "").localeCompare(b.latestSubmissionAt ?? "") || a.code.localeCompare(b.code));
  }
  return copy.sort((a, b) => SEVERITY[a.health] - SEVERITY[b.health] || a.code.localeCompare(b.code));
}

// Colour only where something is wrong; on track and stale stay neutral to keep the table calm.
const HEALTH_BADGE: Record<ProjectHealth, { label: string; variant: "secondary" | "quiet" | "warning" | "danger" }> = {
  on_track: { label: "On track", variant: "secondary" },
  behind_plan: { label: "Behind plan", variant: "warning" },
  stale: { label: "Stale", variant: "quiet" },
  overdue: { label: "Overdue", variant: "danger" },
};

/**
 * Clean read-only Project directory for Admin oversight: single toolbar (search + 3 tabs)
 * and one aligned table without heavy board/card/pill clutter.
 */
export function AdminProjectsDirectory({ rows, today }: { rows: PortfolioRow[]; today: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [sortBy, setSortBy] = useState<SortBy>("severity");
  const [showOptions, setShowOptions] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const attentionCount = useMemo(() => rows.filter((r) => r.health !== "on_track").length, [rows]);
  const onTrackCount = rows.length - attentionCount;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "attention" && row.health === "on_track") return false;
      if (filter === "on_track" && row.health !== "on_track") return false;
      if (!q) return true;
      return [row.code, row.name, row.program ?? "", ...row.partners, ...(row.managers ?? [])].join(" ").toLowerCase().includes(q);
    });
  }, [rows, filter, query]);

  const sorted = useMemo(() => sortRows(visible, sortBy), [visible, sortBy]);

  const groups = useMemo(() => {
    if (groupBy === "none") return [];
    const map = new Map<string, PortfolioRow[]>();
    for (const row of sorted) {
      for (const key of groupKeys(row, groupBy)) map.set(key, [...(map.get(key) ?? []), row]);
    }
    // Groups with the most flagged projects first: that is where oversight is needed.
    return [...map.entries()]
      .map(([key, items]) => ({ key, items, flagged: items.filter((r) => r.health !== "on_track").length }))
      .sort((a, b) => b.flagged - a.flagged || b.items.length - a.items.length || a.key.localeCompare(b.key));
  }, [sorted, groupBy]);

  const pageSize = groupBy === "none" ? PAGE_SIZE : GROUP_PAGE_SIZE;
  const pageTotal = groupBy === "none" ? sorted.length : groups.length;
  const pageCount = Math.max(1, Math.ceil(pageTotal / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const pageGroups = groups.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function renderRow(row: PortfolioRow) {
    const healthBadge = HEALTH_BADGE[row.health];
    return (
      <TR key={row.id} className="animate-fade">
        <TD>
          <Link href={`/projects/${row.id}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
            {row.code} · {row.name}
          </Link>
          {row.reason ? <p className="mt-0.5 max-w-md truncate text-xs text-ink-3">{row.reason}</p> : null}
        </TD>
        <TD className="hidden max-w-[200px] truncate text-ink-2 md:table-cell">{row.partners.join(", ") || "—"}</TD>
        <TD className="whitespace-nowrap">
          <span className="text-sm text-ink-2">{PROJECT_STATUS_LABELS[row.state]}</span>
        </TD>
        <TD className="whitespace-nowrap">
          <Badge variant={healthBadge.variant}>{healthBadge.label}</Badge>
        </TD>
        <TD className={cn(numeric, "hidden whitespace-nowrap sm:table-cell")}>
          {row.mainTarget ? `${Math.round(row.mainTarget.percent)}%` : "—"}
        </TD>
        <TD className="hidden whitespace-nowrap text-xs text-ink-3 lg:table-cell">
          {row.latestSubmissionAt ? relativeDays(row.latestSubmissionAt, today) : "No updates"}
        </TD>
        <TD className="whitespace-nowrap text-right">
          <Link href={`/projects/${row.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">
            Inspect
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </TD>
      </TR>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <CardTitle>
          {groupBy === "none"
            ? `All projects (${formatCount(visible.length)})`
            : `Projects grouped by ${GROUP_OPTIONS.find((option) => option.key === groupBy)?.label.toLowerCase()}`}
        </CardTitle>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search code, name, partner, manager"
                className="h-9 pl-9 pr-8"
                aria-label="Search projects"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-3 hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-xs font-medium">
              {(
                [
                  ["all", `All (${rows.length})`],
                  ["attention", `Flagged (${attentionCount})`],
                  ["on_track", `On track (${onTrackCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilter(key);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded px-2.5 py-1 transition-colors",
                    filter === key ? "bg-surface text-ink shadow-2xs" : "text-ink-3 hover:text-ink"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-expanded={showOptions}
              aria-controls="project-directory-options"
              onClick={() => setShowOptions((shown) => !shown)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              More options
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showOptions && "rotate-180")} aria-hidden="true" />
            </button>
          </div>
          <div
            id="project-directory-options"
            hidden={!showOptions}
            className={cn(
              "flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface-2/50 p-3",
              showOptions && "animate-fade"
            )}
          >
            <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
              Group by
              <select
                aria-label="Group by"
                value={groupBy}
                onChange={(e) => {
                  setGroupBy(e.target.value as GroupBy);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-line bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {GROUP_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
              Sort by
              <select
                aria-label="Sort by"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortBy);
                  setPage(1);
                }}
                className="h-9 rounded-md border border-line bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </CardHeader>

      {groupBy !== "none" ? (
        <p className="border-t border-line px-5 py-3 text-xs text-ink-3">
          {formatCount(groups.length)} groups · {formatCount(visible.length)} projects. Each group shows up to {GROUP_PREVIEW} projects; a project may appear in multiple partner or manager groups.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <CardContent className="py-8 text-center text-sm text-ink-3">No matching projects.</CardContent>
      ) : (
        <Table caption="Projects directory">
          <THead>
            <tr>
              <TH>Project</TH>
              <TH className="hidden md:table-cell">Partners</TH>
              <TH>State</TH>
              <TH>Health</TH>
              <TH className={cn(numeric, "hidden sm:table-cell")}>Key target</TH>
              <TH className="hidden lg:table-cell">Last update</TH>
              <TH className="text-right">View</TH>
            </tr>
          </THead>
          <TBody>
            {groupBy === "none"
              ? pageRows.map(renderRow)
              : pageGroups.map((group) => {
                  const isOpen = open[group.key] ?? false;
                  const shown = showAll[group.key] ? group.items : group.items.slice(0, GROUP_PREVIEW);
                  return (
                    <Fragment key={group.key}>
                      <tr className="border-t border-line bg-surface-2/60">
                        <td colSpan={7} className="px-4 py-2">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpen((prev) => ({ ...prev, [group.key]: !isOpen }))}
                            className="flex w-full items-center gap-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ChevronRight className={cn("h-4 w-4 text-ink-3 transition-transform", isOpen && "rotate-90")} aria-hidden="true" />
                            <span className="font-semibold text-ink">{group.key}</span>
                            <span className="figures text-xs text-ink-3">{formatCount(group.items.length)} projects</span>
                            {group.flagged > 0 ? (
                              <Badge variant="warning" className="ml-auto">{formatCount(group.flagged)} flagged</Badge>
                            ) : (
                              <span className="ml-auto text-xs text-ink-3">All on track</span>
                            )}
                          </button>
                        </td>
                      </tr>
                      {isOpen ? shown.map(renderRow) : null}
                      {isOpen && group.items.length > GROUP_PREVIEW && !showAll[group.key] ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => setShowAll((prev) => ({ ...prev, [group.key]: true }))}
                              className="text-xs font-medium text-brand-ink hover:underline"
                            >
                              Show all {formatCount(group.items.length)} in {group.key}
                            </button>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
          </TBody>
        </Table>
      )}
      <Pagination
        page={currentPage}
        pageSize={pageSize}
        total={pageTotal}
        onPageChange={setPage}
        noun={groupBy === "none" ? "projects" : "groups"}
      />
    </Card>
  );
}
