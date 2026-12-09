"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, CalendarDays, ClipboardCheck, FileText, FolderOpen, Handshake, Plus } from "lucide-react";
import { PROJECT_HEALTH_LABELS, formatAmount, formatDate, type ReviewQueueItem } from "@nirman/shared";
import { KpiBars } from "@/components/dashboard/kpi-bars";
import { NextDeliverable, PortfolioHealthBadge } from "@/components/projects/project-portfolio";
import type { PortfolioDue, PortfolioProject } from "@/components/projects/portfolio-data";
import styles from "@/components/projects/workspace.module.css";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";

function currencyAmount(currency: string, value: string) {
  return `${currency === "INR" ? "₹" : `${currency} `}${formatAmount(value)}`;
}

const HEALTH = [
  { label: "On track", color: "bg-success", statuses: ["on_track"] },
  { label: "At risk", color: "bg-chart-3", statuses: ["behind_plan", "stale"] },
  { label: "Delayed", color: "bg-destructive", statuses: ["overdue"] },
];

function DashboardFilters({ rows, partner, program, health, onPartner, onProgram, onHealth }: {
  rows: PortfolioProject[];
  partner: string;
  program: string;
  health: string;
  onPartner: (value: string) => void;
  onProgram: (value: string) => void;
  onHealth: (value: string) => void;
}) {
  const partners = [...new Set(rows.flatMap((row) => row.partners))].sort();
  const programs = [...new Set(rows.flatMap((row) => row.program ? [row.program] : []))].sort();
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-3">
      <div className="space-y-1">
        <Label htmlFor="overview-partner">CSR partner</Label>
        <NativeSelect id="overview-partner" value={partner} onChange={(event) => onPartner(event.target.value)}>
          <option value="">All CSR partners</option>
          {partners.map((name) => <option key={name}>{name}</option>)}
        </NativeSelect>
      </div>
      <div className="space-y-1">
        <Label htmlFor="overview-program">Program</Label>
        <NativeSelect id="overview-program" value={program} onChange={(event) => onProgram(event.target.value)}>
          <option value="">All programs</option>
          {programs.map((name) => <option key={name}>{name}</option>)}
        </NativeSelect>
      </div>
      <div className="space-y-1">
        <Label htmlFor="overview-health">Health</Label>
        <NativeSelect id="overview-health" value={health} onChange={(event) => onHealth(event.target.value)}>
          <option value="">All health statuses</option>
          {Object.entries(PROJECT_HEALTH_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </NativeSelect>
      </div>
    </div>
  );
}

export function PartnershipOverview({ today, rows, dues, queue }: {
  today: string;
  rows: PortfolioProject[];
  dues: PortfolioDue[];
  queue: ReviewQueueItem[];
}) {
  const [partner, setPartner] = useState("");
  const [program, setProgram] = useState("");
  const [health, setHealth] = useState("");
  const active = rows.filter((row) => row.status === "ACTIVE");
  const matching = rows.filter((row) =>
    (!partner || row.partners.includes(partner))
    && (!program || row.program === program)
    && (!health || row.health?.status === health)
  );
  const selected = matching.filter((row) => row.status === "ACTIVE");
  const ids = new Set(matching.map((row) => row.id));
  const pending = queue.filter((item) => ids.has(item.projectId));
  const deadlines = dues.filter((due) => ids.has(due.projectId) && (due.status === "due_soon" || due.status === "overdue"));
  const dueSoon = deadlines.filter((due) => due.status === "due_soon");
  const attention = selected.filter((row) => row.health && row.health.status !== "on_track");
  const groups = HEALTH.map((group) => ({
    ...group,
    count: selected.filter((row) => row.health && group.statuses.includes(row.health.status)).length,
  }));
  const metrics = [
    { label: "Active CSR partners", value: new Set(selected.flatMap((row) => row.partners)).size, icon: Handshake, href: "/partners" },
    { label: "Active projects", value: selected.length, icon: FolderOpen, href: "#active-projects" },
    { label: "At risk or delayed", value: attention.length, icon: AlertTriangle, href: "#needs-attention" },
    { label: "Pending reviews", value: pending.length, icon: ClipboardCheck, href: "/reviews" },
    { label: "Reports due in 14 days", value: dueSoon.length, icon: CalendarDays, href: "#report-deadlines" },
  ];
  const recentUpdates = selected.filter((row) => row.health?.latestSubmissionAt)
    .sort((a, b) => (b.health?.latestSubmissionAt ?? "").localeCompare(a.health?.latestSubmissionAt ?? ""))
    .slice(0, 5);

  return (
    <div className={`${styles.workspace} space-y-6`}>
      <PageHeader
        title="Partnership manager dashboard"
        description="Track donor commitments, verify operational updates, and monitor upcoming CSR reports."
        actions={
          <>
            {rows.length === 1 && rows[0] ? (
              <Link href={`/projects/${rows[0].id}?tab=reports`} className={buttonVariants({ variant: "outline" })}><FileText aria-hidden="true" /> Generate donor report</Link>
            ) : rows.length ? (
              <details className="relative">
                <summary className={buttonVariants({ variant: "outline" })}><FileText aria-hidden="true" /> Generate donor report</summary>
                <ul aria-label="Choose a project for the donor report" className="absolute z-10 mt-1 max-h-64 w-56 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-md">
                  {rows.map((project) => (
                    <li key={project.id}><Link href={`/projects/${project.id}?tab=reports`} className="block rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-primary-muted">{project.name}</Link></li>
                  ))}
                </ul>
              </details>
            ) : null}
            <Link href="/projects/new" className={buttonVariants()}><Plus aria-hidden="true" /> Create project</Link>
          </>
        }
      />
      <DashboardFilters rows={rows} partner={partner} program={program} health={health} onPartner={setPartner} onProgram={setProgram} onHealth={setHealth} />
      {selected.length === 0 ? (
        <EmptyState icon={FolderOpen} title={active.length ? "No active projects match" : "No active projects"} description={active.length ? "Change the filters to see more projects." : "Active projects and their deadlines will appear here."} action={<Link href="/projects" className={buttonVariants({ variant: "outline" })}>Open project portfolio</Link>} />
      ) : null}
      <section aria-label="Portfolio totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {metrics.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="min-w-0 border border-border bg-card p-4 hover:border-ring rounded-xl">
            <span className="flex items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
              {label}<Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            </span>
            <span className="mt-2 block text-2xl font-semibold tabular-nums">{value}</span>
          </Link>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader actions={<Link href="/projects" className="text-sm font-semibold text-primary hover:underline">View all</Link>}>
            <CardTitle>Portfolio health distribution</CardTitle>
            <CardDescription>Active projects as of {formatDate(today)}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-muted">
              {groups.map((group) => <span key={group.label} className={group.color} style={{ width: selected.length ? `${group.count / selected.length * 100}%` : 0 }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {groups.map((group) => (
                <li key={group.label} className="flex items-center gap-2">
                  <span className={`size-2.5 rounded-full ${group.color}`} aria-hidden="true" />
                  {group.label} <strong className="tabular-nums">{group.count}</strong>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card id="needs-attention" className="scroll-mt-6">
          <CardHeader><CardTitle>Priority action items</CardTitle></CardHeader>
          <CardContent>
            {!attention.length && !pending.length && !deadlines.length ? <p className="text-sm text-muted-foreground">No action items for these projects.</p> : null}
            <ul className="space-y-3 text-sm">
              {attention.slice(0, 3).map((row) => (
                <li key={row.id} className="rounded-lg border border-border p-3">
                  <Link href={`/projects/${row.id}?tab=milestones`} className="font-semibold text-primary hover:underline">{row.name}</Link>
                  <p className="text-muted-foreground">{row.health?.reasons[0]}</p>
                </li>
              ))}
              {pending[0] ? (
                <li className="rounded-lg border border-border p-3">
                  <Link href="/reviews" className="font-semibold text-primary hover:underline">Verify {pending[0].projectName} update</Link>
                  <p className="text-muted-foreground">Submitted by {pending[0].submittedByName} · {formatDate(pending[0].submittedAt)}</p>
                </li>
              ) : null}
              {deadlines[0] ? (
                <li className="rounded-lg border border-border p-3">
                  <Link href={`/projects/${deadlines[0].projectId}?tab=reports`} className="font-semibold text-primary hover:underline">{deadlines[0].kindLabel} · {deadlines[0].projectName}</Link>
                  <p className="text-muted-foreground">{deadlines[0].status === "overdue" ? "Was due" : "Due"} {formatDate(deadlines[0].dueOn)}</p>
                </li>
              ) : null}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader actions={<Link href="/reviews" className={buttonVariants({ variant: "outline", size: "sm" })}>Review queue <ArrowRight aria-hidden="true" /></Link>}>
          <CardTitle>Planned vs. actual KPI achievement</CardTitle>
          <CardDescription>Approved actuals against each indicator’s plan to date and current target.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-2">
          {selected.every((row) => !row.health?.kpis.length) ? <p className="text-sm text-muted-foreground">No indicators to display.</p> : null}
          {selected.filter((row) => row.health?.kpis.length).map((row) => (
            <div key={row.id} className="min-w-0 space-y-3 rounded-lg border border-border p-4">
              <h3 className="font-semibold"><Link href={`/projects/${row.id}?tab=kpis`} className="text-primary hover:underline">{row.name}</Link></h3>
              <KpiBars kpis={row.health?.kpis ?? []} />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card id="active-projects" className="min-w-0 scroll-mt-6">
          <CardHeader actions={<Link href="/projects" className="text-sm font-semibold text-primary hover:underline">Open portfolio</Link>}><CardTitle>Active CSR project status</CardTitle></CardHeader>
          {selected.length ? (
            <Table caption="Active CSR project status">
              <THead><tr><TH>Project &amp; partner</TH><TH>Health</TH><TH className="hidden xl:table-cell">Next deliverable</TH><TH className="hidden xl:table-cell">Spent / received</TH></tr></THead>
              <TBody>
                {selected.slice(0, 6).map((row) => (
                  <TR key={row.id}>
                    <TD>
                      <Link href={`/projects/${row.id}`} className="font-semibold text-primary hover:underline">{row.name}</Link>
                      <span className="block text-xs text-muted-foreground">{row.partners.join(", ") || "No CSR partner"}{row.opsManager ? ` · ${row.opsManager}` : ""}</span>
                    </TD>
                    <TD><PortfolioHealthBadge project={row} /></TD>
                    <TD className="hidden xl:table-cell"><NextDeliverable project={row} due={dues.find((due) => due.projectId === row.id && (due.status === "upcoming" || due.status === "due_soon"))} /></TD>
                    <TD className="hidden tabular-nums xl:table-cell">{row.finances ? `${currencyAmount(row.finances.currency, row.finances.spent)} / ${currencyAmount(row.finances.currency, row.finances.received)}` : "—"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          ) : <CardContent><p className="text-sm text-muted-foreground">No active projects to display.</p></CardContent>}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
            <CardContent>
              {recentUpdates.length ? (
                <ul className="space-y-3 text-sm">
                  {recentUpdates.map((row) => (
                    <li key={row.id}>
                      <Link href={`/projects/${row.id}?tab=progress`} className="font-semibold text-primary hover:underline">{row.name}</Link>
                      <p className="text-muted-foreground">Progress update · {row.health?.latestSubmissionAt ? formatDate(row.health.latestSubmissionAt) : ""}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No progress updates yet.</p>}
            </CardContent>
          </Card>
          <Card id="report-deadlines" className="scroll-mt-6">
          <CardHeader><CardTitle>Report deadlines</CardTitle></CardHeader>
          <CardContent>
            {deadlines.length === 0 ? <p className="text-sm text-muted-foreground">No upcoming or overdue reports for these projects.</p> : (
              <ul className="space-y-3 text-sm">
                {deadlines.map((due) => (
                  <li key={due.id}>
                    <Link href={`/projects/${due.projectId}?tab=reports`} className="font-semibold text-primary hover:underline">{due.kindLabel} · {due.projectName}</Link>
                    <p className={due.status === "overdue" ? "text-destructive" : "text-muted-foreground"}>{due.status === "overdue" ? "Was due" : "Due"} {formatDate(due.dueOn)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
