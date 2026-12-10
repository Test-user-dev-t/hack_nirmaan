import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, Inbox, ShieldCheck, Sparkles } from "lucide-react";
import type { OpsOverview, ProjectHealth, ProjectHealthRow, ReviewQueueItem } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { daysSince, daysUntil, formatCount, formatIndianShort, formatPercent, relativeDays } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ChartCard } from "@/components/charts/chart-card";
import { ColumnChart, StackedBars, type ColumnDatum, type StackRow } from "@/components/charts/charts";
import { Meter, SegmentedBar } from "@/components/charts/figures";
import { findingChips } from "./finding-chips";
import { HEALTH_COLOR, HEALTH_META, HEALTH_ORDER, HealthChip } from "./health-chip";

/*
 * The dashboard's building blocks. Each one summarises; none lists every project. Detail is one
 * click away in Projects, filtered to what was clicked. Every chart can switch to a table.
 */

const SEQ = ["var(--seq-1)", "var(--seq-2)", "var(--seq-3)", "var(--seq-4)", "var(--seq-5)"] as const;

export function countByHealth(rows: readonly ProjectHealthRow[]): Record<ProjectHealth, number> {
  const counts: Record<ProjectHealth, number> = { overdue: 0, behind_plan: 0, stale: 0, on_track: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

export function healthSegments(counts: Record<ProjectHealth, number>, only?: ProjectHealth[]) {
  return [...HEALTH_ORDER]
    .reverse()
    .filter((status) => !only || only.includes(status))
    .map((status) => ({ key: status, label: HEALTH_META[status].label, value: counts[status], color: HEALTH_COLOR[status] }));
}

function sentence(text: string): string {
  const trimmed = text.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

// ---------------------------------------------------------------------------------------------
// Impact so far

interface Measure {
  key: string;
  name: string;
  unit: string;
  achieved: number;
  target: number;
  projects: number;
}

/**
 * The same measure added up across projects ("students reached" in 45 projects). Only like is
 * added to like: the same name, unit and kind of measure. Different measures are never combined.
 */
export function impactMeasures(rows: readonly ProjectHealthRow[]): Measure[] {
  const groups = new Map<string, Measure & { ids: Set<string> }>();
  for (const row of rows) {
    for (const kpi of row.kpis) {
      const key = `${kpi.name.trim().toLowerCase()}|${kpi.unit.trim().toLowerCase()}|${kpi.type}`;
      const group = groups.get(key) ?? { key, name: sentence(kpi.name), unit: kpi.unit, achieved: 0, target: 0, projects: 0, ids: new Set<string>() };
      group.achieved += Number(kpi.achieved) || 0;
      group.target += Number(kpi.target) || 0;
      group.ids.add(row.id);
      group.projects = group.ids.size;
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .filter((g) => g.achieved > 0)
    .sort((a, b) => b.projects - a.projects || b.achieved - a.achieved)
    .map((group) => ({ key: group.key, name: group.name, unit: group.unit, achieved: group.achieved, target: group.target, projects: group.projects }));
}

export function ImpactCard({ measures }: { measures: Measure[] }) {
  const [hero, ...rest] = measures;
  return (
    <Card className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-brand-soft/70 to-transparent" aria-hidden="true" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand-ink" aria-hidden="true" />
          Impact so far
        </CardTitle>
        <CardDescription>Approved figures, each measure added up only across projects that report it.</CardDescription>
      </CardHeader>
      <CardContent className="relative">
        {!hero ? (
          <p className="text-sm text-ink-3">No approved figures yet. They appear here once updates are approved.</p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <p className="text-sm font-medium text-ink-2">{hero.name}</p>
              <p className="mt-1 text-5xl font-semibold leading-none tracking-tight text-ink sm:text-6xl">{formatCount(hero.achieved)}</p>
              <p className="mt-3 text-sm text-ink-3">
                {hero.target > 0 ? (
                  <>
                    of <span className="font-medium text-ink-2">{formatCount(hero.target)}</span> committed ·{" "}
                  </>
                ) : null}
                across {formatCount(hero.projects)} {hero.projects === 1 ? "project" : "projects"}
              </p>
              {hero.target > 0 ? (
                <div className="mt-4 flex items-center gap-3">
                  <Meter percent={(hero.achieved / hero.target) * 100} />
                  <span className="figures text-sm font-semibold text-ink">{formatPercent((hero.achieved / hero.target) * 100)}</span>
                </div>
              ) : null}
            </div>
            {rest.length > 0 ? (
              <ul className="space-y-4 lg:border-l lg:border-line lg:pl-8">
                {rest.slice(0, 4).map((m) => {
                  const percent = m.target > 0 ? (m.achieved / m.target) * 100 : null;
                  return (
                    <li key={m.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm text-ink-2" title={m.name}>
                          {m.name}
                        </span>
                        <span className="shrink-0 text-lg font-semibold text-ink">{formatCount(m.achieved)}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3">
                        <Meter percent={percent ?? 0} size="sm" color="var(--seq-3)" />
                        <span className="figures w-10 shrink-0 text-right text-xs text-ink-3">{percent === null ? "–" : formatPercent(percent)}</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-3">
                        {m.target > 0 ? `of ${formatCount(m.target)} · ` : ""}
                        {formatCount(m.projects)} {m.projects === 1 ? "project" : "projects"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Portfolio health

export function HealthCard({ rows }: { rows: readonly ProjectHealthRow[] }) {
  const counts = countByHealth(rows);
  const total = rows.length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Portfolio health</CardTitle>
        <CardDescription>From milestones, targets and the latest approved update.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <SegmentedBar variant="tall" segments={healthSegments(counts)} label="Projects by status" />
        <ul className="space-y-0.5">
          {HEALTH_ORDER.map((status) => {
            const { Icon, label, text } = HEALTH_META[status];
            return (
              <li key={status}>
                <Link href={`/projects?health=${status}`} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: HEALTH_COLOR[status] }} aria-hidden="true" />
                  <Icon className={cn("h-4 w-4 shrink-0", text)} aria-hidden="true" />
                  <span className="flex-1 text-sm text-ink-2">{label}</span>
                  <span className="figures text-sm font-semibold text-ink">{formatCount(counts[status])}</span>
                  <span className="figures w-11 text-right text-xs text-ink-3">{formatPercent(total ? (counts[status] / total) * 100 : 0)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Targets by how far along they are

const BANDS = [
  { label: "Under 25%", short: "<25%", test: (p: number) => p < 25 },
  { label: "25 to 49%", short: "25–49%", test: (p: number) => p >= 25 && p < 50 },
  { label: "50 to 74%", short: "50–74%", test: (p: number) => p >= 50 && p < 75 },
  { label: "75 to 99%", short: "75–99%", test: (p: number) => p >= 75 && p < 100 },
  { label: "Target met", short: "Met", test: (p: number) => p >= 100 },
] as const;

export function TargetsChart({ rows }: { rows: readonly ProjectHealthRow[] }) {
  const kpis = rows.flatMap((row) => row.kpis).filter((kpi) => kpi.percentOfTarget !== null);
  const data: ColumnDatum[] = BANDS.map((band, i) => ({
    label: band.short,
    detail: band.label,
    value: kpis.filter((kpi) => band.test(kpi.percentOfTarget ?? 0)).length,
    color: SEQ[i]!,
  }));
  const met = data[4]!.value;
  return (
    <ChartCard
      title="How targets are tracking"
      description={`${formatCount(kpis.length)} targets, each against its own commitment. ${formatCount(met)} met so far.`}
      table={{ columns: ["Progress against target", "Targets"], rows: data.map((d) => [d.detail ?? d.label, d.value]) }}
      footer="Students, trainees and saplings are never added or averaged together: each target is counted once, in its band."
    >
      <ColumnChart data={data} unit="targets" label="Targets by progress against their own commitment" />
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Status by CSR partner

export function PartnersChart({ rows }: { rows: readonly ProjectHealthRow[] }) {
  const byPartner = new Map<string, Record<ProjectHealth, number>>();
  for (const row of rows) {
    for (const partner of row.partners) {
      const counts = byPartner.get(partner) ?? { overdue: 0, behind_plan: 0, stale: 0, on_track: 0 };
      counts[row.status] += 1;
      byPartner.set(partner, counts);
    }
  }
  const total = (c: Record<ProjectHealth, number>) => c.overdue + c.behind_plan + c.stale + c.on_track;
  const top = [...byPartner.entries()].sort((a, b) => total(b[1]) - total(a[1]) || a[0].localeCompare(b[0])).slice(0, 8);
  const series = [...HEALTH_ORDER].reverse().map((status) => ({ key: status, label: HEALTH_META[status].label, color: HEALTH_COLOR[status] }));
  const data: StackRow[] = top.map(([name, counts]) => ({ name, href: `/projects?q=${encodeURIComponent(name)}`, ...counts }));
  return (
    <ChartCard
      title="Projects by CSR partner"
      description={`The ${top.length} partners with the most projects, by status. Click a bar to see the projects.`}
      table={{
        columns: ["Partner", ...HEALTH_ORDER.map((s) => HEALTH_META[s].label), "All"],
        rows: top.map(([name, c]) => [name, ...HEALTH_ORDER.map((s) => c[s]), total(c)]),
      }}
    >
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3" aria-label="Legend">
        {series.map((s) => {
          const { Icon } = HEALTH_META[s.key as ProjectHealth];
          return (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
              <Icon className="h-3 w-3" aria-hidden="true" />
              {s.label}
            </li>
          );
        })}
      </ul>
      <StackedBars rows={data} series={series} unit="projects" label={`Projects by CSR partner and status: ${top.map(([n, c]) => `${n} ${total(c)}`).join(", ")}`} />
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------------------------
// When projects last sent an update

const AGES = [
  { label: "This week", short: "≤ 7 d", test: (d: number) => d <= 7 },
  { label: "8 to 14 days ago", short: "8–14 d", test: (d: number) => d > 7 && d <= 14 },
  { label: "15 to 30 days ago", short: "15–30 d", test: (d: number) => d > 14 && d <= 30 },
  { label: "1 to 2 months ago", short: "1–2 mo", test: (d: number) => d > 30 && d <= 60 },
  { label: "Over 2 months ago", short: "2 mo +", test: (d: number) => d > 60 },
] as const;

export function FreshnessChart({ rows, today }: { rows: readonly ProjectHealthRow[]; today: string }) {
  const days = rows.map((row) => (row.latestSubmissionAt ? daysSince(row.latestSubmissionAt, today) : null));
  const never = days.filter((d) => d === null).length;
  const data: ColumnDatum[] = AGES.map((age, i) => ({
    label: age.short,
    detail: age.label,
    value: days.filter((d): d is number => d !== null && age.test(d)).length,
    color: SEQ[i]!,
  }));
  if (never > 0) data.push({ label: "None", detail: "No update yet", value: never, color: "var(--line-strong)" });
  const recent = data[0]!.value + data[1]!.value;
  return (
    <ChartCard
      title="Last update"
      description={`${formatCount(recent)} of ${formatCount(rows.length)} projects sent progress in the last 14 days.`}
      table={{ columns: ["Last approved update", "Projects"], rows: data.map((d) => [d.detail ?? d.label, d.value]) }}
    >
      <ColumnChart data={data} unit="projects" label="Projects by how long ago they last sent an update" height={220} />
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------------------------
// This month's reporting (ops overview)

function monthName(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export function ReportingCard({ ops }: { ops: OpsOverview }) {
  const projects = ops.projects;
  const sitesMissing = projects.reduce((sum, p) => sum + p.sitesNotReported.length, 0);
  const allReported = projects.filter((p) => p.sitesNotReported.length === 0).length;
  const blockers = projects.reduce((sum, p) => sum + p.openBlockers, 0);
  const sentBack = projects.reduce((sum, p) => sum + p.changesRequested, 0);
  const overdueChecks = projects.reduce((sum, p) => sum + p.checksOverdue, 0);
  const funded = projects.filter((p) => Number(p.allocated) > 0);
  const allocated = funded.reduce((sum, p) => sum + Number(p.allocated), 0);
  const spent = funded.reduce((sum, p) => sum + Number(p.spent), 0);
  const reportedShare = projects.length ? (allReported / projects.length) * 100 : 0;
  const figures = [
    { label: "Sites not reported", value: sitesMissing, alert: sitesMissing > 0 },
    { label: "Open blockers", value: blockers, alert: blockers > 0 },
    { label: "Sent back for changes", value: sentBack, alert: false },
    { label: "Checks overdue", value: overdueChecks, alert: overdueChecks > 0 },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reporting for {monthName(ops.month.start)}</CardTitle>
        <CardDescription>Which projects have every site reported, and what is holding work up.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-ink-2">Projects with every site reported</span>
            <span className="text-sm font-semibold text-ink">
              {formatCount(allReported)} <span className="font-normal text-ink-3">of {formatCount(projects.length)}</span>
            </span>
          </div>
          <Meter percent={reportedShare} className="mt-2" color="var(--seq-3)" />
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {figures.map((f) => (
            <div key={f.label} className="rounded-lg border border-line bg-surface-2/50 px-3 py-2.5">
              <dt className="text-xs text-ink-3">{f.label}</dt>
              <dd className={cn("mt-0.5 text-xl font-semibold", f.alert ? "text-warn-ink" : "text-ink")}>{formatCount(f.value)}</dd>
            </div>
          ))}
        </dl>
        {funded.length > 0 ? (
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-ink-2">Funds spent</span>
              <span className="text-sm font-semibold text-ink">
                ₹{formatIndianShort(spent)} <span className="font-normal text-ink-3">of ₹{formatIndianShort(allocated)}</span>
              </span>
            </div>
            <Meter percent={allocated ? (spent / allocated) * 100 : 0} className="mt-2" color="var(--seq-4)" />
            <p className="mt-1.5 text-xs text-ink-3">
              Recorded for {formatCount(funded.length)} of {formatCount(projects.length)} projects.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Targets coming due

export function DueTargets({ rows, today }: { rows: readonly ProjectHealthRow[]; today: string }) {
  const open = rows.flatMap((row) =>
    row.kpis
      .filter((kpi) => kpi.deadline && kpi.percentOfTarget !== null && kpi.percentOfTarget < 100)
      .map((kpi) => ({ row, kpi, days: daysUntil(kpi.deadline as string, today) }))
  );
  const missed = open.filter((item) => item.days < 0).length;
  const soon = open.filter((item) => item.days >= 0).sort((a, b) => a.days - b.days).slice(0, 5);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Targets coming due</CardTitle>
        <CardDescription>
          Not yet met, nearest deadline first.
          {missed > 0 ? ` ${formatCount(missed)} more passed their deadline without being met.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {soon.length === 0 ? (
          <p className="text-sm text-ink-3">No open targets are due.</p>
        ) : (
          <ul className="space-y-4">
            {soon.map(({ row, kpi, days }) => (
              <li key={kpi.kpiId}>
                <Link href={`/projects/${row.id}`} className="group block">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium text-ink group-hover:text-brand-ink" title={row.name}>
                      {row.name}
                    </span>
                    <span className={cn("shrink-0 text-xs font-medium", days <= 30 ? "text-warn-ink" : "text-ink-3")}>
                      {days === 0 ? "due today" : `in ${formatCount(days)} d`}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3">
                    <Meter percent={kpi.percentOfTarget ?? 0} size="sm" color="var(--seq-3)" />
                    <span className="figures w-10 shrink-0 text-right text-xs font-medium text-ink">{formatPercent(kpi.percentOfTarget ?? 0)}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-3">
                    {sentence(kpi.name)}: {formatCount(Number(kpi.achieved))} of {formatCount(Number(kpi.target))}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Lists

export function NeedsYou({ rows, total, today }: { rows: readonly ProjectHealthRow[]; total: number; today: string }) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        actions={
          total > rows.length ? (
            <Link href="/projects?health=attention" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
              See all {formatCount(total)} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        <CardTitle>Needs attention</CardTitle>
        <CardDescription>Most serious first, with the reason.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-2 pb-2 sm:px-3">
        {rows.length === 0 ? (
          <EmptyState icon={CheckCircle2} kind="done" title="Every project is on track" description="Nothing is overdue, behind plan or quiet." className="mx-2 mb-3" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/projects/${row.id}`} className="group flex items-start gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: HEALTH_COLOR[row.status] }} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink group-hover:text-brand-ink" title={row.name}>
                        {row.name}
                      </span>
                      <span className="figures shrink-0 text-xs text-ink-3">{row.code}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-sm text-ink-3">{row.reasons[0] ?? "Needs a look"}</p>
                    <p className="mt-1 truncate text-xs text-ink-3">
                      {row.partners.join(", ") || "No partner"} · {row.latestSubmissionAt ? `updated ${relativeDays(row.latestSubmissionAt, today)}` : "no update yet"}
                    </p>
                  </div>
                  <HealthChip status={row.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function WaitingForReview({ queue, today }: { queue: readonly ReviewQueueItem[]; today: string }) {
  const oldest = [...queue].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).slice(0, 6);
  return (
    <Card className="flex flex-col">
      <CardHeader
        actions={
          queue.length > 0 ? (
            <Link href="/reviews" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
              Open queue <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        <CardTitle>Waiting for review</CardTitle>
        <CardDescription>{queue.length > 0 ? `${formatCount(queue.length)} updates, oldest first.` : "Updates appear here when they are sent."}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-2 pb-2 sm:px-3">
        {queue.length === 0 ? (
          <EmptyState icon={Inbox} kind="done" title="Nothing waiting" description="You have reviewed every update." className="mx-2 mb-3" />
        ) : (
          <ul className="divide-y divide-line">
            {oldest.map((item) => {
              const waited = daysSince(item.submittedAt, today);
              return (
                <li key={item.submissionId}>
                  <Link
                    href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                    className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink" aria-hidden="true">
                      <ClipboardCheck className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink group-hover:text-brand-ink">{item.projectName}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {item.isCorrection ? "Correction · " : ""}from {item.submittedByName}
                      </span>
                    </span>
                    <span className={cn("figures shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", waited > 7 ? "bg-warn-soft text-warn-ink" : "bg-surface-2 text-ink-3")}>
                      {waited === 0 ? "today" : `${waited} d`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentlyUpdated({ rows, today }: { rows: readonly ProjectHealthRow[]; today: string }) {
  const recent = rows
    .filter((row) => row.latestSubmissionAt)
    .sort((a, b) => (b.latestSubmissionAt ?? "").localeCompare(a.latestSubmissionAt ?? ""))
    .slice(0, 6);
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Recently updated</CardTitle>
        <CardDescription>The latest progress sent in.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-2 pb-2 sm:px-3">
        {recent.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-ink-3">No updates have been sent yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((row) => (
              <li key={row.id}>
                <Link href={`/projects/${row.id}`} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: HEALTH_COLOR[row.status] }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink group-hover:text-brand-ink">{row.name}</span>
                    <span className="block truncate text-xs text-ink-3">{row.partners.join(", ") || row.code}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-3">{relativeDays(row.latestSubmissionAt ?? today, today)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Editorial portfolio finding + live project status tiles

export function PortfolioFinding({
  rows,
  onTrackCount,
  attentionCount,
  onTrackShare,
}: {
  rows: readonly ProjectHealthRow[];
  onTrackCount: number;
  attentionCount: number;
  onTrackShare: number;
}) {
  const chips = findingChips(rows);
  const summarised = chips.shown.length < rows.length;
  return (
    <section
      aria-label="Portfolio finding"
      className="rounded-xl border border-line border-t-[3px] border-t-brand bg-surface p-6 shadow-xs sm:p-7"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
            <ShieldCheck className="h-4 w-4 text-brand-ink" aria-hidden="true" />
            Portfolio finding · Live approved data
          </p>
          <h2 className="font-serif text-2xl font-normal leading-tight tracking-tight text-ink sm:text-4xl">
            {formatCount(onTrackCount)} {onTrackCount === 1 ? "project is" : "projects are"} on track.
            <br />
            <span className="text-brand-ink">
              {formatCount(attentionCount)} {attentionCount === 1 ? "requires" : "require"} attention.
            </span>
          </h2>
          {summarised && chips.shown.length > 0 ? <p className="text-xs text-ink-3">Most serious first.</p> : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {chips.shown.map((row) => (
              <Link
                key={row.id}
                href={`/projects/${row.id}`}
                title={`${row.code} ${row.name} — ${HEALTH_META[row.status].label}`}
                aria-label={`${row.name}, ${HEALTH_META[row.status].label}`}
                className="flex h-6 min-w-6 items-center justify-center rounded border border-line px-1.5 text-[11px] font-medium transition-transform hover:scale-105"
                style={{
                  backgroundColor: row.status === "on_track" ? "var(--ok-soft)" : "var(--warn-soft)",
                  color: row.status === "on_track" ? "var(--ok-ink)" : "var(--warn-ink)",
                }}
              >
                {row.status === "on_track" ? row.code : `${row.code} ·`}
              </Link>
            ))}
            {chips.moreAttention > 0 ? (
              <Link
                href="/projects?health=attention"
                className="flex h-6 items-center rounded border border-dashed border-line px-2 text-[11px] font-medium text-warn-ink hover:bg-surface-2"
              >
                +{formatCount(chips.moreAttention)} more need attention
              </Link>
            ) : null}
            {chips.onTrackHidden > 0 ? (
              <Link
                href="/projects?health=on_track"
                className="flex h-6 items-center rounded border border-dashed border-line px-2 text-[11px] font-medium text-ok-ink hover:bg-surface-2"
              >
                {formatCount(chips.onTrackHidden)} on track
              </Link>
            ) : null}
          </div>
          {attentionCount > 0 ? (
            <Link
              href="/projects?health=attention"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline"
            >
              Inspect projects needing attention <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        <div className="shrink-0 border-t border-line pt-4 lg:w-56 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">On-track rate</p>
          <p className="figures mt-1 text-5xl font-medium tracking-tight text-brand-ink">
            {formatPercent(onTrackShare)}
          </p>
          <Meter percent={onTrackShare} className="mt-3" color="var(--ok)" />
          <p className="mt-2 text-xs text-ink-3">
            {formatCount(onTrackCount)} of {formatCount(rows.length)} active projects
          </p>
        </div>
      </div>
    </section>
  );
}
