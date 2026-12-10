"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import { CalendarRange, FolderKanban, LayoutGrid, Rows3, Search, Table as TableIcon } from "lucide-react";
import {
  PROJECT_HEALTH,
  PROJECT_HEALTH_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  formatDate,
  type ProjectHealth,
  type ProjectListFilters,
  type ProjectListResponse,
} from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { HealthChip } from "@/components/dashboard/health-chip";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { ViewSwitcher } from "@/components/ui/view-switcher";

type PortfolioView = "table" | "cards";
type Density = "comfortable" | "compact";

export function ProjectsPortfolio({
  initial,
  filters,
  queryString,
}: {
  initial: ProjectListResponse;
  filters: ProjectListFilters;
  queryString: string;
}) {
  const [{ projects, page, healthCounts, programmes }, setResult] = useState(initial);
  const [view, setView] = useState<PortfolioView>("table");
  const [density, setDensity] = useState<Density>("comfortable");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const filtered = Boolean(filters.q || filters.programId || filters.health || filters.status);
  const allHealthCount = Object.values(healthCounts).reduce((sum, count) => sum + count, 0);

  function healthLink(health: ProjectHealth | ""): string {
    const query = new URLSearchParams(queryString);
    if (health) query.set("health", health);
    else query.delete("health");
    return `/projects?${query}`;
  }

  async function loadMore(): Promise<void> {
    if (!page.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(false);
    try {
      const query = new URLSearchParams(queryString);
      query.set("cursor", page.nextCursor);
      const next = await apiGet<ProjectListResponse>(`/api/projects?${query}`);
      setResult((current) => {
        const shown = new Set(current.projects.map((row) => row.id));
        return { ...next, projects: [...current.projects, ...next.projects.filter((row) => !shown.has(row.id))] };
      });
    } catch {
      setLoadError(true);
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
      </CardHeader>

      <div className="space-y-3 border-t border-slate-100 px-4 py-3 sm:px-5">
        <Form action="/projects" className="flex flex-wrap items-end gap-3">
          {filters.health ? <input type="hidden" name="health" value={filters.health} /> : null}
          <div className="w-full min-w-0 flex-1 basis-full sm:basis-48">
            <Label htmlFor="projects-search" className="text-xs text-slate-500">Search projects</Label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                id="projects-search"
                name="q"
                defaultValue={filters.q}
                maxLength={100}
                placeholder="Project name or code"
                className="pl-9"
              />
            </div>
          </div>
          <div className="w-full min-w-0 sm:w-44">
            <Label htmlFor="projects-programme" className="text-xs text-slate-500">Programme</Label>
            <NativeSelect id="projects-programme" name="programId" defaultValue={filters.programId ?? ""} className="mt-1">
              <option value="">All programmes</option>
              {programmes.map((programme) => (
                <option key={programme.id} value={programme.id}>{programme.name}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full min-w-0 sm:w-36">
            <Label htmlFor="projects-status" className="text-xs text-slate-500">State</Label>
            <NativeSelect id="projects-status" name="status" defaultValue={filters.status ?? ""} className="mt-1">
              <option value="">All states</option>
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>{PROJECT_STATUS_LABELS[status]}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-full min-w-0 sm:w-36">
            <Label htmlFor="projects-sort" className="text-xs text-slate-500">Sort by</Label>
            <NativeSelect id="projects-sort" name="sort" defaultValue={filters.sort || "code"} className="mt-1">
              <option value="code">Project code</option>
              <option value="name">Project name</option>
              <option value="health">Health, most urgent first</option>
            </NativeSelect>
          </div>
          <Button type="submit" variant="outline">Apply filters</Button>
          {queryString ? <Link href="/projects" className={buttonVariants({ variant: "ghost" })}>Clear filters</Link> : null}
        </Form>
        <nav aria-label="Filter projects by health" className="flex flex-wrap gap-2">
          {(["", ...PROJECT_HEALTH] as const).map((health) => {
            const active = health === (filters.health ?? "");
            return (
              <Link
                key={health}
                href={healthLink(health)}
                aria-current={active ? "true" : undefined}
                className={buttonVariants({ variant: active ? "default" : "outline", size: "sm" })}
              >
                {health ? PROJECT_HEALTH_LABELS[health] : "All health"}{" "}
                <span className="tabular-nums">({health ? healthCounts[health] : allHealthCount})</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {projects.length === 0 ? (
        <CardContent className="pt-4">
          <EmptyState
            icon={FolderKanban}
            title={filtered ? "No projects match" : "No projects yet"}
            description={filtered ? "Try clearing your search or filters." : "Projects you have access to will appear here."}
          />
        </CardContent>
      ) : view === "table" ? (
        <Table caption="Projects" density={density}>
          <THead>
            <tr>
              <TH>Project</TH>
              <TH className="hidden md:table-cell">CSR Partner</TH>
              <TH className="hidden sm:table-cell">Next milestone</TH>
              <TH>Health</TH>
              <TH className="hidden lg:table-cell">State</TH>
            </tr>
          </THead>
          <TBody>
            {projects.map((project) => (
              <TR key={project.id}>
                <TD>
                  <Link href={`/projects/${project.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                    {project.name}
                  </Link>
                  <span className="block font-mono text-xs text-slate-500">{project.code}</span>
                  <span className="block text-xs text-slate-600">{project.programme?.name ?? "No programme"}</span>
                </TD>
                <TD className="hidden md:table-cell">{project.partners.join(", ") || "None"}</TD>
                <TD className="hidden sm:table-cell tabular-nums">
                  {project.nextMilestoneDate ? formatDate(project.nextMilestoneDate) : "None upcoming"}
                </TD>
                <TD>
                  <HealthChip status={project.health} />
                  <span className="mt-1 block text-xs text-slate-500 lg:hidden">{PROJECT_STATUS_LABELS[project.status]}</span>
                </TD>
                <TD className="hidden lg:table-cell">
                  <ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : (
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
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
                <div className="flex flex-wrap items-center gap-2">
                  <HealthChip status={project.health} />
                  <p className="text-xs text-slate-600">{project.programme?.name ?? "No programme"}</p>
                </div>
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

      {loadError ? <p role="alert" className="px-4 py-2 text-sm text-red-700">Could not load more projects. Try again.</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
        <p role="status">Showing {projects.length} of {page.total} {page.total === 1 ? "project" : "projects"}</p>
        {page.nextCursor ? (
          <Button type="button" variant="outline" size="sm" loading={loadingMore} onClick={() => void loadMore()}>
            Load more projects
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
