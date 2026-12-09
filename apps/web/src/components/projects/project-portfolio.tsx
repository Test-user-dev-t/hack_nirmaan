"use client";

import { NavigationLink } from "@/components/feedback/navigation-link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, FolderKanban, LayoutGrid, List } from "lucide-react";
import { PROJECT_STATUS_LABELS, formatDate } from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import type { PortfolioDue, PortfolioProject } from "./portfolio-data";

const PAGE_SIZE = 10;
const range = (project: PortfolioProject) => `${formatDate(project.startDate)} – ${formatDate(project.endDate)}`;

export function PortfolioHealthBadge({ project }: { project: PortfolioProject }) {
  return project.status === "ACTIVE" && project.health
    ? <HealthChip status={project.health.status} />
    : <Badge variant="secondary">{PROJECT_STATUS_LABELS[project.status]}</Badge>;
}

export function NextDeliverable({ project, due }: { project: PortfolioProject; due?: PortfolioDue | undefined }) {
  if (due && (!project.nextMilestoneDate || due.dueOn <= project.nextMilestoneDate)) {
    return <>{due.kindLabel} · {formatDate(due.dueOn)}</>;
  }
  return project.nextMilestoneDate ? <>Milestone · {formatDate(project.nextMilestoneDate)}</> : <>None scheduled</>;
}

export function ProjectPortfolio({ rows, dues }: { rows: PortfolioProject[]; dues: PortfolioDue[] }) {
  const router = useRouter();
  const [view, setView] = useState<"table" | "cards">("table");
  const [search, setSearch] = useState("");
  const [program, setProgram] = useState("");
  const [atRisk, setAtRisk] = useState(false);
  const [page, setPage] = useState(0);
  const programs = [...new Set(rows.flatMap((row) => row.program ? [row.program] : []))].sort();
  const matching = rows.filter((row) =>
    (!atRisk || (row.status === "ACTIVE" && row.health && row.health.status !== "on_track"))
    && (!program || row.program === program)
    && [row.name, row.code, ...row.partners].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  const nextReports = new Map<string, PortfolioDue>();
  for (const due of dues) {
    if ((due.status === "upcoming" || due.status === "due_soon") && !nextReports.has(due.projectId)) nextReports.set(due.projectId, due);
  }
  const first = page * PAGE_SIZE;
  const visible = matching.slice(first, first + PAGE_SIZE);

  if (rows.length === 0) {
    return <EmptyState icon={FolderKanban} title="No projects yet" description="Projects you can access will appear here." />;
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 pt-5">
        <div className="min-w-0 flex-1 basis-52 space-y-1">
          <Label htmlFor="portfolio-search">Search projects</Label>
          <Input id="portfolio-search" placeholder="Name, code, or CSR partner" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        </div>
        <div className="min-w-0 basis-44 space-y-1">
          <Label htmlFor="portfolio-program">Program</Label>
          <NativeSelect id="portfolio-program" value={program} onChange={(event) => { setProgram(event.target.value); setPage(0); }}>
            <option value="">All programs</option>
            {programs.map((item) => <option key={item}>{item}</option>)}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant={atRisk ? "default" : "outline"} aria-pressed={atRisk} onClick={() => { setAtRisk(!atRisk); setPage(0); }}>Needs attention</Button>
          <div className="flex gap-1" role="group" aria-label="Portfolio view">
            <Button type="button" variant={view === "table" ? "secondary" : "ghost"} aria-pressed={view === "table"} onClick={() => setView("table")}><List aria-hidden="true" /> Table</Button>
            <Button type="button" variant={view === "cards" ? "secondary" : "ghost"} aria-pressed={view === "cards"} onClick={() => setView("cards")}><LayoutGrid aria-hidden="true" /> Cards</Button>
          </div>
        </div>
      </CardContent>

      {visible.length === 0 ? (
        <CardContent><EmptyState icon={FolderKanban} title="No projects match" description="Try a different search or filter." /></CardContent>
      ) : view === "table" ? (
        <Table caption="Project portfolio">
          <THead>
            <tr>
              <TH>Project &amp; donor</TH><TH className="hidden lg:table-cell">Program</TH>
              <TH className="hidden xl:table-cell">Ops manager</TH><TH className="hidden xl:table-cell">Milestones</TH>
              <TH>Health</TH><TH className="hidden lg:table-cell">Last update</TH>
              <TH className="hidden sm:table-cell">Next deliverable</TH>
            </tr>
          </THead>
          <TBody>
            {visible.map((project) => {
              const href = `/projects/${project.id}`;
              return (
                <TR className="cursor-pointer" key={project.id} onClick={(event) => { if (!(event.target as HTMLElement).closest("a")) router.push(href); }}>
                  <TD className="min-w-0 break-words">
                    <NavigationLink href={href} className="font-semibold text-indigo-700 hover:underline">{project.name}</NavigationLink>
                    <span className="mt-1 block text-xs text-slate-500">{project.partners.join(", ") || "No CSR partner"}</span>
                    <span className="block text-xs text-slate-500">{range(project)}</span>
                    <span className="mt-1 block text-xs text-slate-600 sm:hidden"><NextDeliverable project={project} due={nextReports.get(project.id)} /></span>
                  </TD>
                  <TD className="hidden lg:table-cell">{project.program ?? "—"}</TD>
                  <TD className="hidden xl:table-cell">{project.opsManager ?? "Unassigned"}</TD>
                  <TD className="hidden tabular-nums xl:table-cell">{project.milestoneCount}</TD>
                  <TD><PortfolioHealthBadge project={project} /></TD>
                  <TD className="hidden tabular-nums lg:table-cell">{project.health?.latestSubmissionAt ? formatDate(project.health.latestSubmissionAt) : "None yet"}</TD>
                  <TD className="hidden sm:table-cell"><NextDeliverable project={project} due={nextReports.get(project.id)} /></TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      ) : (
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((project) => (
            <NavigationLink key={project.id} href={`/projects/${project.id}`} className="block min-w-0 space-y-2 rounded-lg border border-slate-200 p-4 hover:border-indigo-400 hover:bg-indigo-50">
              <div className="flex items-start justify-between gap-2">
                <p className="break-words font-semibold text-indigo-700">{project.name}</p>
                <ArrowUpRight className="size-4 shrink-0 text-indigo-700" aria-hidden="true" />
              </div>
              <p className="text-sm text-slate-500">{project.partners.join(", ") || "No CSR partner"} · {range(project)}</p>
              <PortfolioHealthBadge project={project} />
              <dl className="space-y-1 text-sm">
                <div><dt className="inline font-medium">Program </dt><dd className="inline">{project.program ?? "Unspecified"}</dd></div>
                <div><dt className="inline font-medium">Ops manager </dt><dd className="inline">{project.opsManager ?? "Unassigned"}</dd></div>
                <div><dt className="inline font-medium">Next deliverable </dt><dd className="inline"><NextDeliverable project={project} due={nextReports.get(project.id)} /></dd></div>
              </dl>
            </NavigationLink>
          ))}
        </CardContent>
      )}
      <CardFooter className="flex-wrap justify-between">
        <p aria-live="polite" className="text-sm text-slate-500">{matching.length ? `Showing ${first + 1}–${first + visible.length} of ${matching.length} projects` : "0 projects"}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button type="button" variant="outline" size="sm" disabled={first + PAGE_SIZE >= matching.length} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </CardFooter>
    </Card>
  );
}
