"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarRange, FolderKanban, LayoutGrid, Rows3, Search, Table as TableIcon, X } from "lucide-react";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, formatDate, type PageInfo, type ProjectListItem, type ProjectStatus } from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ViewSwitcher } from "@/components/ui/view-switcher";

type PortfolioView = "table" | "cards";
type Density = "comfortable" | "compact";

/** Searchable, paged Project Portfolio with Table/Card view switcher and density control. */
export function ProjectsPortfolio({
  initialProjects,
  initialPage,
}: {
  initialProjects: ProjectListItem[];
  initialPage?: PageInfo;
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [page, setPage] = useState<PageInfo | undefined>(initialPage);
  const [view, setView] = useState<PortfolioView>("table");
  const [density, setDensity] = useState<Density>("comfortable");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "">("");
  const [loadingMore, setLoadingMore] = useState(false);

  const normalized = query.trim().toLowerCase();
  const visible = projects.filter((p) => {
    if (statusFilter && p.status !== statusFilter) return false;
    if (normalized && ![p.name, p.code, ...p.partners].join(" ").toLowerCase().includes(normalized)) return false;
    return true;
  });

  async function runServerSearch(nextQuery: string): Promise<void> {
    setQuery(nextQuery);
    const qs = new URLSearchParams({ limit: "50" });
    if (nextQuery.trim()) qs.set("q", nextQuery.trim());
    try {
      const res = await apiGet<{ projects: ProjectListItem[]; page?: PageInfo }>(`/api/projects?${qs.toString()}`);
      setProjects(res.projects);
      setPage(res.page);
    } catch {
      // Keep current list on transient search error.
    }
  }

  async function loadMore(): Promise<void> {
    if (!page?.nextCursor) return;
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams({ limit: "50", cursor: page.nextCursor });
      if (query.trim()) qs.set("q", query.trim());
      const res = await apiGet<{ projects: ProjectListItem[]; page?: PageInfo }>(`/api/projects?${qs.toString()}`);
      setProjects((prev) => [...prev, ...res.projects]);
      setPage(res.page);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Card>
      <CardHeader
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {view === "table" ? (
              <button
                type="button"
                onClick={() => setDensity((d) => (d === "comfortable" ? "compact" : "comfortable"))}
                aria-pressed={density === "compact"}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                {density === "compact" ? "Compact" : "Comfortable"}
              </button>
            ) : null}
            <ViewSwitcher<PortfolioView>
              label="Projects layout"
              value={view}
              onChange={setView}
              options={[
                { value: "table", label: "Table", icon: TableIcon },
                { value: "cards", label: "Cards", icon: LayoutGrid },
              ]}
            />
          </div>
        }
      >
        <CardTitle>All projects</CardTitle>
        <CardDescription>
          Open a project to manage commitments, milestones, sites, progress updates, funds, and donor reports.
        </CardDescription>
      </CardHeader>

      <div className="border-t border-slate-100 px-5 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <Label htmlFor="projects-search" className="text-xs text-slate-500">Search projects</Label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                id="projects-search"
                value={query}
                onChange={(e) => void runServerSearch(e.target.value)}
                placeholder="Name, code, or CSR partner..."
                className="pl-9"
              />
            </div>
          </div>
          <div className="w-full sm:w-48">
            <Label htmlFor="projects-status" className="text-xs text-slate-500">State</Label>
            <NativeSelect
              id="projects-status"
              className="mt-1"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | "")}
            >
              <option value="">All states</option>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>
              ))}
            </NativeSelect>
          </div>
          {query || statusFilter ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatusFilter("");
                void runServerSearch("");
              }}
            >
              <X aria-hidden="true" /> Clear
            </Button>
          ) : null}
        </div>
      </div>

      {visible.length === 0 ? (
        <CardContent className="pt-4">
          <EmptyState
            icon={FolderKanban}
            title="No projects match"
            description="Try clearing your search or status filter."
          />
        </CardContent>
      ) : view === "table" ? (
        <Table caption="Projects" density={density}>
          <THead>
            <tr>
              <TH>Project</TH>
              <TH className="hidden md:table-cell">CSR Partner</TH>
              <TH className="hidden sm:table-cell">Next milestone</TH>
              <TH>State</TH>
            </tr>
          </THead>
          <TBody>
            {visible.map((project) => (
              <TR key={project.id}>
                <TD>
                  <Link href={`/projects/${project.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                    {project.name}
                  </Link>
                  <span className="block font-mono text-xs text-slate-500">{project.code}</span>
                </TD>
                <TD className="hidden md:table-cell">{project.partners.join(", ") || "None"}</TD>
                <TD className="hidden sm:table-cell tabular-nums">
                  {project.nextMilestoneDate ? formatDate(project.nextMilestoneDate) : "None upcoming"}
                </TD>
                <TD>
                  <ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : (
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-indigo-300"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs text-slate-500">{project.code}</span>
                  <ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
                </div>
                <p className="font-semibold text-slate-900 group-hover:text-indigo-700">{project.name}</p>
                <p className="text-xs text-slate-600">{project.partners.join(", ") || "No CSR partner linked"}</p>
              </div>
              <p className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums">
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                {project.nextMilestoneDate ? `Next milestone ${formatDate(project.nextMilestoneDate)}` : "No upcoming milestones"}
              </p>
            </Link>
          ))}
        </CardContent>
      )}

      {page?.nextCursor ? (
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>Showing {projects.length} of {page.total}</span>
          <Button type="button" variant="outline" size="sm" loading={loadingMore} onClick={() => void loadMore()}>
            Load more projects
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
