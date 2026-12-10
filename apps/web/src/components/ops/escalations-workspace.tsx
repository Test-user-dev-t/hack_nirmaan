"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, History, ShieldAlert, Users } from "lucide-react";
import {
  CHECK_ESCALATION_DAYS,
  type CheckQueueItem,
  type DashboardSummary,
  type OpsOverview,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { toast } from "@/components/ui/toast";

/**
 * Governance escalation view for Admin: shows only SLA-breached checks,
 * open blockers, and overdue/stale project flags, with audited break-glass override
 * only on items stalled past CHECK_ESCALATION_DAYS.
 */
export function EscalationsWorkspace({
  initialSummary,
  initialOverview,
  initialChecks,
}: {
  initialSummary: DashboardSummary;
  initialOverview: OpsOverview;
  initialChecks: CheckQueueItem[];
}) {
  const router = useRouter();
  const [summary, setSummary] = useState(initialSummary);
  const [overview, setOverview] = useState(initialOverview);
  const [checks, setChecks] = useState(initialChecks);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const escalatedChecks = checks.filter((item) => item.escalated);
  const blockerProjects = overview.projects.filter((p) => p.openBlockers > 0 || p.checksOverdue > 0);
  const totalOpenBlockers = overview.projects.reduce((sum, p) => sum + p.openBlockers, 0);

  async function refresh(): Promise<void> {
    const [nextSummary, nextOverview, nextChecks] = await Promise.all([
      apiGet<DashboardSummary>("/api/dashboard/summary"),
      apiGet<OpsOverview>("/api/ops/overview"),
      apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue?limit=50").then((r) => r.queue),
    ]);
    setSummary(nextSummary);
    setOverview(nextOverview);
    setChecks(nextChecks);
    router.refresh();
  }

  async function handleOverride(item: CheckQueueItem, decision: "PASSED" | "CHANGES_REQUESTED"): Promise<void> {
    const note = reasons[item.submissionId]?.trim() ?? "";
    if (!note) {
      toast.error("Override reason required", "Record why this escalated item is being overridden for the audit log.");
      return;
    }
    setBusyId(item.submissionId);
    try {
      await apiPost(`/api/submissions/${item.submissionId}/checks`, {
        decision,
        comment: `[Escalation override] ${note}`,
      });
      setReasons((prev) => ({ ...prev, [item.submissionId]: "" }));
      toast.success(
        decision === "PASSED" ? "Escalation override passed" : "Returned via escalation override",
        "Logged in the Activity log."
      );
      await refresh();
    } catch (error) {
      toast.error("Override failed", error instanceof Error ? error.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="GOVERNANCE & SLA"
        title="Escalations"
        description={`Exceptions waiting past ${CHECK_ESCALATION_DAYS} days, open project blockers, and overdue milestones. Routine reviews belong to Operations and Partnership.`}
        meta={<Badge variant="secondary">Admin escalation & override</Badge>}
        actions={
          <>
            <Link href="/people" className={buttonVariants({ variant: "outline" })}>
              <Users aria-hidden="true" />
              People & roles
            </Link>
            <Link href="/audit" className={buttonVariants({ variant: "outline" })}>
              <History aria-hidden="true" />
              Activity log
            </Link>
          </>
        }
      />

      <section aria-label="Escalation counts" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label={`SLA checks (${CHECK_ESCALATION_DAYS}d+)`}
          value={formatCount(escalatedChecks.length)}
          icon={Clock}
          tone={escalatedChecks.length > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label="Open blockers"
          value={formatCount(totalOpenBlockers)}
          icon={ShieldAlert}
          tone={totalOpenBlockers > 0 ? "red" : "emerald"}
        />
        <StatCard
          label="Overdue milestones"
          value={formatCount(summary.counts.overdueMilestones)}
          icon={AlertTriangle}
          tone={summary.counts.overdueMilestones > 0 ? "red" : "slate"}
        />
        <StatCard
          label="Stale projects"
          value={formatCount(summary.counts.staleProjects)}
          icon={Clock}
          tone={summary.counts.staleProjects > 0 ? "amber" : "slate"}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-warn-ink" aria-hidden="true" />
            SLA-breached field checks ({formatCount(escalatedChecks.length)})
          </CardTitle>
          <CardDescription>
            Updates waiting {CHECK_ESCALATION_DAYS}+ days for Operations first check. Reassign staff in People or record an audited override reason.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {escalatedChecks.length === 0 ? (
            <p className="text-sm text-ink-3">No field updates are past the {CHECK_ESCALATION_DAYS}-day escalation threshold.</p>
          ) : (
            escalatedChecks.map((item) => (
              <div key={item.submissionId} className="rounded-lg border border-warn/40 bg-warn-soft/20 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className="font-medium text-ink hover:text-brand-ink hover:underline"
                    >
                      {item.projectCode} · {item.projectName}
                    </Link>
                    <p className="text-xs text-ink-3">
                      {item.siteName ?? "Site"} · {item.periodStart} → {item.periodEnd} · from {item.submittedByName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="warning">Escalated · {item.waitingDays}d</Badge>
                    {item.isCorrection ? <Badge variant="info">Correction</Badge> : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Input
                    className="max-w-md"
                    placeholder="Override reason (required · recorded in audit log)"
                    value={reasons[item.submissionId] ?? ""}
                    onChange={(e) => setReasons((prev) => ({ ...prev, [item.submissionId]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === item.submissionId}
                    onClick={() => void handleOverride(item, "CHANGES_REQUESTED")}
                  >
                    Override: send back
                  </Button>
                  <Button
                    size="sm"
                    disabled={busyId === item.submissionId}
                    onClick={() => void handleOverride(item, "PASSED")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Override: pass check
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Projects with blockers or overdue checks ({formatCount(blockerProjects.length)})</CardTitle>
            <CardDescription>Open blockers raised on milestones/activities and overdue first checks.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {blockerProjects.length === 0 ? (
              <p className="text-sm text-ink-3">No open blockers or overdue checks across active projects.</p>
            ) : (
              blockerProjects.map((p) => (
                <div key={p.projectId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm">
                  <div>
                    <Link href={`/projects/${p.projectId}?tab=milestones`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                      {p.projectCode} · {p.projectName}
                    </Link>
                    <p className="text-xs text-ink-3">
                      {p.sitesNotReported.length} site(s) missing reports · {p.changesRequested} awaiting resubmission
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.openBlockers > 0 ? <Badge variant="danger">{p.openBlockers} blocker(s)</Badge> : null}
                    {p.checksOverdue > 0 ? <Badge variant="warning">{p.checksOverdue} overdue</Badge> : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Portfolio risk watchlist ({formatCount(summary.needsAttention.length)})</CardTitle>
            <CardDescription>Projects flagged at risk or overdue, ordered by severity.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.needsAttention.length === 0 ? (
              <p className="text-sm text-ink-3">All active projects are on track.</p>
            ) : (
              summary.needsAttention.map((row) => (
                <div key={row.id} className="rounded-lg border border-line p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/projects/${row.id}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                      {row.code} · {row.name}
                    </Link>
                    <Badge variant={row.status === "overdue" ? "danger" : "warning"}>
                      {row.status === "overdue" ? "Overdue" : "At risk"}
                    </Badge>
                  </div>
                  {row.reasons.length > 0 ? (
                    <p className="mt-1 text-xs text-ink-3">{row.reasons.join(" · ")}</p>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
