"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Banknote, CalendarDays, ChartNoAxesColumn, ClipboardCheck, FileText, Flag, FolderOpen, Handshake, Plus } from "lucide-react";
import { FUND_ORIGIN_LABELS, PROJECT_HEALTH_LABELS, REPORT_DUE_SOON_DAYS, formatDate, type ReviewQueueItem } from "@nirman/shared";
import { activitySeries, dailyCounts, dayOffset, reviewCounts, weekChange } from "@/components/charts/activity-data";
import { dashboardCard, dashboardDivide, dashboardLink, dashboardMuted, dashboardOutline, dashboardPrimary, dashboardScope, DashboardEmpty, DashboardPanel, DetailsLink, MetricTile } from "@/components/charts/dashboard-ui";
import { DeadlineTimeline } from "@/components/charts/deadline-timeline";
import { HealthDistribution, ProjectHealthChip } from "@/components/charts/health-distribution";
import { FundsBar, KpiBullet, ProgressRing } from "@/components/charts/progress";
import { moneyLabel } from "@/components/partners/money";
import { ReviewPipeline } from "@/components/charts/review-pipeline";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import type { CalendarItem } from "@/lib/api-types/calendar";
import { cn } from "@/lib/utils";
import { portfolioFunds, upcomingDeadlines, type DashboardProject } from "./overview-model";

function DashboardFilter({ id, label, all, options, value, onChange }: {
  id: string;
  label: string;
  all: string;
  options: [string, string][];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="text-inherit">{label}</Label>
      <NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cn(dashboardCard, "w-full")}>
        <option value="">{all}</option>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </NativeSelect>
    </div>
  );
}

function ProjectsList({ projects, milestones }: { projects: DashboardProject[]; milestones: CalendarItem[] }) {
  if (!projects.length) return <DashboardEmpty icon={FolderOpen}>No active projects to display</DashboardEmpty>;
  return (
    <ul className={dashboardDivide}>
      {projects.slice(0, 6).map((project) => {
        const entries = milestones.filter((item) => item.projectId === project.id);
        const completed = entries.filter((item) => item.status === "done").length;
        const total = project.milestoneCount;
        const href = `/projects/${encodeURIComponent(project.id)}`;
        return (
          <li key={project.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1 basis-36 space-y-1.5">
              <Link href={href} className={cn(dashboardLink, "block text-sm")}>{project.name}</Link>
              {project.partners.length ? <p className={cn(dashboardMuted, "break-words text-xs")}>{project.partners.join(" · ")}</p> : null}
              {project.health ? <ProjectHealthChip status={project.health.status} /> : null}
            </div>
            {total > 0 && entries.length === total ? (
              <Link href={`${href}?tab=milestones`} className="flex items-center gap-2 rounded-md">
                <ProgressRing value={completed / total * 100} center={`${completed}/${total}`} label={`${completed} of ${total} milestones completed`} />
                <span className={cn(dashboardMuted, "text-xs")}>Milestones</span>
                <span className="sr-only">for {project.name}</span>
              </Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function PartnershipOverview({ today, timeZone, rows, items, queue }: {
  today: string;
  timeZone: string;
  rows: DashboardProject[];
  items: CalendarItem[];
  queue: ReviewQueueItem[];
}) {
  const [partner, setPartner] = useState("");
  const [program, setProgram] = useState("");
  const [health, setHealth] = useState("");
  const matching = rows.filter((row) => (!partner || row.partners.includes(partner))
    && (!program || row.program === program) && (!health || row.health?.status === health));
  const selected = matching.filter((row) => row.status === "ACTIVE");
  const ids = new Set(matching.map((row) => row.id));
  const calendar = items.filter((item) => ids.has(item.projectId));
  const deadlines = upcomingDeadlines(calendar, today);
  const dueSoon = deadlines.filter((item) => item.kind === "REPORT_DUE" && item.status === "due_soon");
  const reportsThisWeek = dueSoon.filter((item) => item.date < dayOffset(today, 7)).length;
  const pending = queue.filter((item) => ids.has(item.projectId));
  const attention = selected.filter(({ health }) => health && health.status !== "on_track");
  const submissions = matching.flatMap((project) => project.submissions);
  const updates = activitySeries(submissions.map(({ submittedAt }) => submittedAt), today, timeZone);
  const funds = portfolioFunds(selected);
  const onTrack = selected.filter((project) => project.health?.status === "on_track").length;
  const projectsWithKpis = selected.filter((row) => row.health?.kpis.length);
  const recent = rows.length ? `As of ${formatDate(today)}` : undefined;

  return (
    <div className={cn(dashboardScope, "space-y-5 bg-[var(--dashboard-bg)] p-0.5")}>
      <PageHeader
        title={<span className="text-[var(--dashboard-ink)]">Partnership manager dashboard</span>}
        description={recent ? <span className={dashboardMuted}>{recent}</span> : undefined}
        actions={
          <>
            {rows.length === 1 ? (
              <Link href={`/projects/${encodeURIComponent(rows[0].id)}?tab=reports`} className={cn(buttonVariants({ variant: "outline" }), dashboardOutline)}><FileText aria-hidden="true" /> Generate donor report</Link>
            ) : rows.length > 1 ? (
              <details className="relative">
                <summary className={cn(buttonVariants({ variant: "outline" }), dashboardOutline)}><FileText aria-hidden="true" /> Generate donor report</summary>
                <ul aria-label="Choose a project for the donor report" className={cn(dashboardCard, "absolute left-0 z-10 mt-2 max-h-64 w-56 max-w-[calc(100vw-3rem)] overflow-y-auto rounded-lg border p-2 sm:right-0 sm:left-auto")}>
                  {rows.map((project) => (
                    <li key={project.id}><Link href={`/projects/${encodeURIComponent(project.id)}?tab=reports`} className={cn(dashboardLink, "block rounded p-2 text-sm")}>{project.name}</Link></li>
                  ))}
                </ul>
              </details>
            ) : null}
            <Link href="/projects/new" className={cn(buttonVariants(), dashboardPrimary)}><Plus aria-hidden="true" /> Create project</Link>
          </>
        }
      />
      {rows.length === 0 ? <DashboardEmpty icon={FolderOpen}>No projects yet</DashboardEmpty> : (
        <>
          <div role="group" aria-label="Portfolio filters" className={cn(dashboardCard, "grid gap-3 rounded-xl border p-3 sm:grid-cols-3")}>
            <DashboardFilter id="overview-partner" label="CSR partner" all="All CSR partners" options={[...new Set(rows.flatMap((row) => row.partners))].sort().map((name) => [name, name])} value={partner} onChange={setPartner} />
            <DashboardFilter id="overview-program" label="Program" all="All programs" options={[...new Set(rows.flatMap((row) => row.program ? [row.program] : []))].sort().map((name) => [name, name])} value={program} onChange={setProgram} />
            <DashboardFilter id="overview-health" label="Health" all="All health statuses" options={Object.entries(PROJECT_HEALTH_LABELS)} value={health} onChange={setHealth} />
          </div>
          {matching.length === 0 ? <DashboardEmpty icon={FolderOpen}>No projects match these filters</DashboardEmpty> : (
            <>
              <section aria-label="Portfolio totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <MetricTile label="Active CSR partners" value={new Set(selected.flatMap((row) => row.partners)).size} icon={Handshake} href="/partners" />
                <MetricTile label="Active projects" value={selected.length} icon={FolderOpen} href="#active-projects" detail={selected.length ? `${onTrack} on track` : undefined} />
                <MetricTile label="Needs attention" value={attention.length} icon={AlertTriangle} href="#needs-attention" detail={attention.length ? `${attention.filter((row) => row.health?.status === "overdue").length} overdue` : undefined} />
                <MetricTile label="Pending reviews" value={pending.length} icon={ClipboardCheck} href="/reviews" />
                <MetricTile label="Reports due in 14 days" value={dueSoon.length} icon={CalendarDays} href="/report-calendar"
                  detail={dueSoon.length ? `${reportsThisWeek} in the next 7 days` : undefined}
                  series={dueSoon.length ? { name: "Upcoming report deadlines by day", points: dailyCounts(dueSoon.map(({ date }) => date), today, REPORT_DUE_SOON_DAYS + 1) } : undefined} />
                <MetricTile label="Updates in 7 days" value={updates.current} icon={ChartNoAxesColumn} href="#review-pipeline" detail={weekChange(updates.delta)}
                  series={updates.hasActivity ? { name: "Updates submitted per day over the last 14 days", points: updates.points } : undefined} />
              </section>
              <div className="grid items-start gap-4 md:grid-cols-2">
                <DashboardPanel title="Priority action items" id="needs-attention">
                  {attention.length || pending.length ? (
                    <ul className={dashboardDivide}>
                      {attention.slice(0, 3).map(({ id, name, health }) => (
                        <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <Link href={`/projects/${encodeURIComponent(id)}`} className={cn(dashboardLink, "min-w-0 text-sm")}>{name}</Link>
                          {health ? <ProjectHealthChip status={health.status} /> : null}
                        </li>
                      ))}
                      {pending[0] ? (
                        <li className="py-2.5 first:pt-0 last:pb-0">
                          <DetailsLink href={`/reviews?id=${encodeURIComponent(pending[0].submissionId)}`}>Review {pending[0].projectName} update</DetailsLink>
                        </li>
                      ) : null}
                    </ul>
                  ) : <DashboardEmpty icon={ClipboardCheck}>No action items for these projects</DashboardEmpty>}
                </DashboardPanel>
                <DashboardPanel title="Portfolio health">
                  <HealthDistribution statuses={selected.map(({ health }) => health?.status ?? null)} />
                </DashboardPanel>
              </div>
              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <DashboardPanel id="active-projects" title="Active CSR projects" action={<DetailsLink href="/projects">Open portfolio</DetailsLink>}>
                  <ProjectsList projects={selected} milestones={calendar.filter(({ kind }) => kind === "MILESTONE")} />
                </DashboardPanel>
                <DashboardPanel title="Upcoming deadlines" action={<DetailsLink href="/calendar">Open calendar</DetailsLink>}>
                  <DeadlineTimeline items={deadlines.slice(0, 5)} />
                </DashboardPanel>
              </div>
              <div className="grid items-start gap-4 lg:grid-cols-2">
                <DashboardPanel title="Planned vs. actual KPIs">
                  {projectsWithKpis.length ? (
                    <ul className="space-y-4">
                      {projectsWithKpis.map((project) => (
                        <li key={project.id} className="space-y-2.5 rounded-lg border border-[var(--dashboard-line)] p-3">
                          <h3 className="text-sm"><Link href={`/projects/${encodeURIComponent(project.id)}?tab=kpis`} className={dashboardLink}>{project.name}</Link></h3>
                          <ul className="space-y-3">
                            {project.health?.kpis.slice(0, 3).map((kpi) => (
                              <li key={kpi.kpiId}><KpiBullet name={kpi.name} achieved={kpi.achieved} planned={kpi.planned} target={kpi.target} unit={kpi.unit} /></li>
                            ))}
                          </ul>
                          {(project.health?.kpis.length ?? 0) > 3 ? <DetailsLink href={`/projects/${encodeURIComponent(project.id)}?tab=kpis`}>All KPIs for {project.name}</DetailsLink> : null}
                        </li>
                      ))}
                    </ul>
                  ) : <DashboardEmpty icon={Flag}>No project indicators yet</DashboardEmpty>}
                </DashboardPanel>
                <div className="min-w-0 space-y-4">
                  <DashboardPanel title="Project funds">
                    {funds.length ? (
                      <div className="space-y-5">
                        {funds.map(({ currency, origins, utilised }) => (
                          <div key={currency} className="space-y-3">
                            {origins.map(({ origin, committed, released }) => (
                              <div key={origin} className="space-y-1.5">
                                <h3 className={cn(dashboardMuted, "text-xs font-semibold")}>{FUND_ORIGIN_LABELS[origin]} · {currency}</h3>
                                <FundsBar currency={currency} committed={committed} released={released} utilised={origins.length === 1 ? utilised : undefined} />
                              </div>
                            ))}
                            {origins.length !== 1 ? (
                              <p className="flex flex-wrap justify-between gap-2 text-sm">
                                <span className={dashboardMuted}>Utilised by projects</span><strong>{moneyLabel(currency, utilised)}</strong>
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : <DashboardEmpty icon={Banknote}>No funds recorded for active projects</DashboardEmpty>}
                  </DashboardPanel>
                  <DashboardPanel id="review-pipeline" title="Review pipeline" action={<DetailsLink href="/reviews">Review queue</DetailsLink>}>
                    <ReviewPipeline counts={reviewCounts(submissions)} />
                  </DashboardPanel>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
