"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { PROJECT_STATUS_LABELS, type ProjectHealth } from "@nirman/shared";
import type { PortfolioRow } from "@/components/portfolio/portfolio";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { formatCount, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminFilter = "all" | "attention" | "on_track";

const HEALTH_BADGE: Record<ProjectHealth, { label: string; variant: "success" | "warning" | "danger" }> = {
  on_track: { label: "On track", variant: "success" },
  behind_plan: { label: "Behind plan", variant: "warning" },
  stale: { label: "Stale", variant: "warning" },
  overdue: { label: "Overdue", variant: "danger" },
};

/**
 * Clean read-only Project directory for Admin oversight: single toolbar (search + 3 tabs)
 * and one aligned table without heavy board/card/pill clutter.
 */
export function AdminProjectsDirectory({ rows, today }: { rows: PortfolioRow[]; today: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");

  const attentionCount = useMemo(() => rows.filter((r) => r.health !== "on_track").length, [rows]);
  const onTrackCount = rows.length - attentionCount;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "attention" && row.health === "on_track") return false;
      if (filter === "on_track" && row.health !== "on_track") return false;
      if (!q) return true;
      return [row.code, row.name, ...row.partners].join(" ").toLowerCase().includes(q);
    });
  }, [rows, filter, query]);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <CardTitle>All projects ({formatCount(visible.length)})</CardTitle>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, name, or partner"
              className="h-9 pl-9 pr-8"
              aria-label="Search projects"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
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
                onClick={() => setFilter(key)}
                className={cn(
                  "rounded px-2.5 py-1 transition-colors",
                  filter === key ? "bg-surface text-ink shadow-2xs" : "text-ink-3 hover:text-ink"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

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
            {visible.map((row) => {
              const healthBadge = HEALTH_BADGE[row.health];
              return (
                <TR key={row.id}>
                  <TD>
                    <Link href={`/projects/${row.id}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                      {row.code} · {row.name}
                    </Link>
                    {row.reason ? <p className="mt-0.5 max-w-md truncate text-xs text-ink-3">{row.reason}</p> : null}
                  </TD>
                  <TD className="hidden max-w-[200px] truncate text-ink-2 md:table-cell">
                    {row.partners.join(", ") || "—"}
                  </TD>
                  <TD className="whitespace-nowrap">
                    <ProjectStatusBadge status={row.state} label={PROJECT_STATUS_LABELS[row.state]} />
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
                    <Link
                      href={`/projects/${row.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline"
                    >
                      Inspect
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
