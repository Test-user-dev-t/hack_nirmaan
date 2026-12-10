"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, MapPin, Wallet } from "lucide-react";
import { formatDate, type CheckQueueItem, type PageInfo } from "@nirman/shared";
import { AssignCoordinator } from "@/components/projects/assign-coordinator";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ViewSwitcher } from "@/components/ui/view-switcher";
import { BlockerList } from "./blocker-list";
import { FirstCheck } from "./first-check";
import type { OperationsProject } from "./work-types";

type Queue = "checks" | "blockers" | "overdue" | "sites" | "expenses" | "corrections" | "missing";

interface WorkRow {
  key: string;
  title: string;
  meta: string;
  hint?: string | null;
  href: string;
  action: string;
}

function Row({ title, meta, hint, children }: { title: string; meta: string; hint?: string | null; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-stone-200 bg-white p-3 sm:items-center sm:p-4">
      <div className="min-w-0 flex-1 basis-48 space-y-1 text-sm">
        <p className="break-words font-semibold text-slate-900">{title}</p>
        <p className="text-slate-600">{meta}</p>
        {hint ? <p className="whitespace-pre-wrap break-words text-slate-700">{hint}</p> : null}
      </div>
      {children}
    </li>
  );
}

function WorkRows({ rows }: { rows: WorkRow[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <Row key={row.key} title={row.title} meta={row.meta} hint={row.hint}>
          <Link href={row.href} className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-11" })}
            aria-label={`${row.action} · ${row.title}`}>
            {row.action}
          </Link>
        </Row>
      ))}
    </ul>
  );
}

export function OpsWorkspace({ month, projects, checks, page, isEscalatedChecker }: {
  month: { start: string; end: string };
  projects: OperationsProject[];
  checks: CheckQueueItem[];
  page: PageInfo;
  isEscalatedChecker: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Queue>("checks");
  const [selected, setSelected] = useState<CheckQueueItem | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const visibleChecks = checks.filter((check) => !completed.includes(check.submissionId));
  const totalChecks = Math.max(0, page.total - checks.length + visibleChecks.length);

  const blockers = projects.flatMap((project) => project.blockers.filter((row) => row.fromField)
    .map((row) => ({ ...row, projectId: project.projectId, projectName: project.projectName })))
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt));
  const overdue = projects.flatMap((project) => [
    ...project.overdueMilestones.map((row) => ({ ...row, kind: "Milestone", site: null, anchor: "milestone" })),
    ...project.overdueActivities.map((row) => ({ ...row, kind: "Activity", anchor: "activity" })),
  ].map((row) => ({
    key: row.id, title: row.title,
    meta: [project.projectName, row.site, row.kind, `Due ${formatDate(row.due)}`].filter(Boolean).join(" · "),
    due: row.due, href: `/projects/${project.projectId}?tab=plan#${row.anchor}-${row.id}`,
    action: `Open ${row.kind.toLowerCase()}`,
  }))).sort((a, b) => a.due.localeCompare(b.due));
  const sites = projects.flatMap((project) => project.unassignedSites.map((row) => ({
    ...row, projectId: project.projectId, projectName: project.projectName,
  })));
  const expenses = projects.flatMap((project) => project.queriedExpenses.map((row) => ({
    key: row.id, title: row.title, meta: `${project.projectName} · ${formatDate(row.date)}`, hint: row.note,
    href: `/projects/${project.projectId}?tab=funds#expense-${row.id}`, action: "Open expense",
  })));
  const corrections = projects.flatMap((project) => project.corrections.map((row) => ({
    key: row.id, title: row.site ?? project.projectName,
    meta: `${project.projectCode} · ${formatDate(row.periodStart)} to ${formatDate(row.periodEnd)}`,
    href: `/projects/${project.projectId}/submissions/${row.id}`, action: "Open update",
  })));
  const missing = projects.flatMap((project) => project.missingSites.map((row) => ({
    key: row.id, title: row.name, meta: project.projectName,
    href: `/projects/${project.projectId}?tab=progress#submit`, action: "Open progress",
  })));

  const queues = {
    checks: {
      value: "checks", label: "First checks", icon: ClipboardCheck, count: totalChecks,
      title: "Field updates waiting for first check",
      description: isEscalatedChecker ? "Partnership can check updates that have waited three days." : "Review the oldest update first. Pass it to Partnership or ask the coordinator for changes.",
      empty: "There are no field updates on this page.",
    },
    blockers: {
      value: "blockers", label: "Field blockers", icon: AlertTriangle, count: blockers.length,
      title: "Field blockers to resolve", description: "Resolve a blocker once the site can continue.", empty: "No open blockers from field coordinators.",
    },
    overdue: {
      value: "overdue", label: "Overdue work", icon: CalendarClock, count: overdue.length,
      title: "Overdue milestones and activities", description: "Open each item to see what the team planned.", empty: "No milestones or activities are overdue.",
    },
    sites: {
      value: "sites", label: "Unassigned sites", icon: MapPin, count: sites.length,
      title: "Sites without a coordinator", description: "Choose an available field coordinator for each site.", empty: "Every active site has a coordinator.",
    },
    expenses: {
      value: "expenses", label: "Queried expenses", icon: Wallet, count: expenses.length,
      title: "Expenses finance queried", description: "Read the finance note and record a correction in Funds.", empty: "Finance has no open questions about expenses.",
    },
    corrections: {
      value: "corrections", label: "Updates to correct", count: corrections.length,
      title: "Updates with changes requested", description: "Open an update to read the reviewer's feedback.", empty: "No updates were sent back for changes.",
    },
    missing: {
      value: "missing", label: "Missing site updates", count: missing.length,
      title: `Sites without a report for ${formatDate(month.start)} to ${formatDate(month.end)}`,
      description: "Follow up with the coordinator or open the project to record progress.", empty: "Every active site has an update for this period.",
    },
  } as const;
  const queue = queues[tab];
  const work = { overdue, expenses, corrections, missing };

  return (
    <div className="space-y-4">
      <ViewSwitcher<Queue> label="Work queue" value={tab} options={Object.values(queues)} onChange={setTab} />
      <Card>
        <CardHeader>
          <CardTitle>{queue.title}</CardTitle>
          <CardDescription>{queue.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(tab === "checks" ? visibleChecks.length : queue.count) === 0 ? (
            <EmptyState icon={CheckCircle2} title={tab === "checks" && page.total === 0 ? "All caught up" : queue.count === 0 ? "Nothing waiting" : "Page cleared"}
              description={tab === "checks" && page.total === 0 ? "No field updates are waiting for your first check." : queue.empty} />
          ) : tab === "checks" ? (
            <ul className="space-y-2">
              {visibleChecks.map((item) => (
                <Row key={item.submissionId} title={item.siteName ?? item.projectName}
                  meta={`${item.projectCode} · ${item.projectName} · ${item.submittedByName}`}
                  hint={`${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}${item.isCorrection ? " · Correction" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.escalated ? "danger" : "warning"}>
                      {item.waitingDays <= 0 ? "Less than 1 day" : `${item.waitingDays} ${item.waitingDays === 1 ? "day" : "days"}`}{item.escalated ? " · Escalated" : ""}
                    </Badge>
                    <Button type="button" size="sm" className="min-h-11" onClick={() => setSelected(item)}>Inspect &amp; check</Button>
                  </div>
                </Row>
              ))}
            </ul>
          ) : tab === "blockers" ? <BlockerList blockers={blockers} /> : tab === "sites" ? (
            <ul className="space-y-2">
              {sites.map((site) => (
                <Row key={site.id} title={site.name} meta={site.projectName}>
                  <AssignCoordinator projectId={site.projectId} site={site} />
                </Row>
              ))}
            </ul>
          ) : <WorkRows rows={work[tab]} />}
          {tab === "checks" && page.nextCursor ? (
            <Link href={`/ops?cursor=${encodeURIComponent(page.nextCursor)}`} className={buttonVariants({ variant: "outline" })}>Next first checks</Link>
          ) : null}
        </CardContent>
      </Card>
      <FirstCheck item={selected} onClose={() => setSelected(null)} onSaved={() => {
        if (selected) setCompleted((items) => [...items, selected.submissionId]);
        setSelected(null);
        router.refresh();
      }} />
    </div>
  );
}
