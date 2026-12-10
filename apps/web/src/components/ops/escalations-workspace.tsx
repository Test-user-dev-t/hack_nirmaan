"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock, History, ShieldAlert, Users } from "lucide-react";
import {
  CHECK_ESCALATION_DAYS,
  type CheckQueueItem,
  type DashboardSummary,
  type OpsOverview,
  type OpsProjectOverview,
  type ProjectHealthRow,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type EscalationFilter = "all" | "blockers" | "risk";

interface UnifiedRow {
  projectId: string;
  code: string;
  name: string;
  severity: "overdue" | "stale" | "blocked" | "attention";
  leadReason: string;
  extraCount: number;
  openBlockers: number;
  checksOverdue: number;
  missingSites: number;
  changesRequested: number;
}

function buildRows(summary: DashboardSummary, overview: OpsOverview): UnifiedRow[] {
  const opsById = new Map<string, OpsProjectOverview>(overview.projects.map((p) => [p.projectId, p]));
  const healthById = new Map<string, ProjectHealthRow>(summary.needsAttention.map((p) => [p.id, p]));
  const ids = new Set<string>();
  for (const p of summary.needsAttention) ids.add(p.id);
  for (const p of overview.projects) {
    if (p.openBlockers > 0 || p.checksOverdue > 0 || p.sitesNotReported.length > 0) ids.add(p.projectId);
  }

  const rows: UnifiedRow[] = [];
  for (const id of ids) {
    const h = healthById.get(id);
    const o = opsById.get(id);
    const openBlockers = o?.openBlockers ?? 0;
    const checksOverdue = o?.checksOverdue ?? 0;
    const missingSites = o?.sitesNotReported.length ?? 0;
    const changesRequested = o?.changesRequested ?? 0;
    const reasons = h?.reasons ?? [];
    const leadReason =
      reasons[0] ??
      (openBlockers > 0
        ? `${openBlockers} open blocker${openBlockers === 1 ? "" : "s"}`
        : checksOverdue > 0
          ? `${checksOverdue} SLA check${checksOverdue === 1 ? "" : "s"} overdue`
          : `${missingSites} site${missingSites === 1 ? "" : "s"} awaiting report`);
    const severity: UnifiedRow["severity"] =
      openBlockers > 0 || checksOverdue > 0
        ? "blocked"
        : h?.status === "overdue"
          ? "overdue"
          : h?.status === "stale"
            ? "stale"
            : "attention";

    rows.push({
      projectId: id,
      code: h?.code ?? o?.projectCode ?? "",
      name: h?.name ?? o?.projectName ?? "",
      severity,
      leadReason,
      extraCount: Math.max(0, reasons.length - 1),
      openBlockers,
      checksOverdue,
      missingSites,
      changesRequested,
    });
  }

  const rank: Record<UnifiedRow["severity"], number> = { blocked: 0, overdue: 1, stale: 2, attention: 3 };
  return rows.sort((a, b) => rank[a.severity] - rank[b.severity] || a.code.localeCompare(b.code));
}

const SEVERITY_LABEL: Record<UnifiedRow["severity"], { label: string; variant: "danger" | "warning" | "secondary" }> = {
  blocked: { label: "SLA / Blocked", variant: "danger" },
  overdue: { label: "Overdue", variant: "danger" },
  stale: { label: "Stale", variant: "warning" },
  attention: { label: "Watch", variant: "secondary" },
};

/**
 * Governance Escalations workspace for Admin: compact SLA override bar + one unified
 * risk & blocker table, without scattered prose cards.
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
  const [filter, setFilter] = useState<EscalationFilter>("all");

  const escalatedChecks = checks.filter((item) => item.escalated);
  const totalOpenBlockers = overview.projects.reduce((sum, p) => sum + p.openBlockers, 0);
  const allRows = buildRows(summary, overview);
  const visibleRows = allRows.filter((row) => {
    if (filter === "blockers") return row.openBlockers > 0 || row.checksOverdue > 0 || row.missingSites > 0;
    if (filter === "risk") return row.severity === "overdue" || row.severity === "stale";
    return true;
  });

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
      toast.error("Override reason required", "Enter a reason before overriding.");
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
        "Logged in Activity log."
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
        eyebrow={`GOVERNANCE · SLA ${CHECK_ESCALATION_DAYS}D+`}
        title="Escalations"
        description="Stalled approvals, open blockers, and flagged projects."
        actions={
          <>
            <Link href="/people" className={buttonVariants({ variant: "outline" })}>
              <Users aria-hidden="true" />
              People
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
          label="Flagged projects"
          value={formatCount(allRows.length)}
          icon={Clock}
          tone={allRows.length > 0 ? "amber" : "slate"}
        />
      </section>

      {escalatedChecks.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-5 py-3.5 text-sm">
          <span className="flex items-center gap-2 font-medium text-ink">
            <CheckCircle2 className="h-4 w-4 text-ok-ink" aria-hidden="true" />
            All field checks are within the {CHECK_ESCALATION_DAYS}-day SLA.
          </span>
          <span className="text-xs text-ink-3">Break-glass override appears only when a check stalls {CHECK_ESCALATION_DAYS}+ days.</span>
        </div>
      ) : (
        <Card className="border-warn/50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-warn-ink" aria-hidden="true" />
              SLA override queue ({formatCount(escalatedChecks.length)})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {escalatedChecks.map((item) => (
              <div key={item.submissionId} className="flex flex-col gap-3 rounded-lg border border-line p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className="font-medium text-ink hover:text-brand-ink hover:underline"
                    >
                      {item.projectCode} · {item.projectName}
                    </Link>
                    <Badge variant="warning">{item.waitingDays}d stalled</Badge>
                    {item.isCorrection ? <Badge variant="info">Correction</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-3">
                    {item.siteName ?? "Site"} · {item.periodStart} to {item.periodEnd} · {item.submittedByName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-64"
                    placeholder="Audit reason (required)"
                    value={reasons[item.submissionId] ?? ""}
                    onChange={(e) => setReasons((prev) => ({ ...prev, [item.submissionId]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === item.submissionId}
                    onClick={() => void handleOverride(item, "CHANGES_REQUESTED")}
                  >
                    Send back
                  </Button>
                  <Button
                    size="sm"
                    disabled={busyId === item.submissionId}
                    onClick={() => void handleOverride(item, "PASSED")}
                  >
                    Override pass
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>Attention & blocker register ({formatCount(visibleRows.length)})</CardTitle>
          <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-xs font-medium">
            {(
              [
                ["all", `All (${allRows.length})`],
                ["blockers", "SLA & reporting"],
                ["risk", "Overdue / stale"],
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
        </CardHeader>
        {visibleRows.length === 0 ? (
          <CardContent className="py-8 text-center text-sm text-ink-3">
            No items match this filter.
          </CardContent>
        ) : (
          <Table caption="Projects requiring governance attention">
            <THead>
              <tr>
                <TH>Project</TH>
                <TH>Severity</TH>
                <TH>Lead issue</TH>
                <TH className="hidden md:table-cell">Signals</TH>
                <TH className="text-right">Action</TH>
              </tr>
            </THead>
            <TBody>
              {visibleRows.map((row) => {
                const badge = SEVERITY_LABEL[row.severity];
                return (
                  <TR key={row.projectId}>
                    <TD className="whitespace-nowrap">
                      <Link href={`/projects/${row.projectId}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                        {row.code}
                      </Link>
                      <span className="block max-w-[200px] truncate text-xs text-ink-3">{row.name}</span>
                    </TD>
                    <TD className="whitespace-nowrap">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TD>
                    <TD>
                      <span className="text-ink-2">{row.leadReason}</span>
                      {row.extraCount > 0 ? (
                        <span className="ml-1.5 text-xs text-ink-3">+{row.extraCount} more</span>
                      ) : null}
                    </TD>
                    <TD className="hidden whitespace-nowrap md:table-cell">
                      <div className="flex flex-wrap gap-1.5">
                        {row.openBlockers > 0 ? <Badge variant="danger">{row.openBlockers} blocker</Badge> : null}
                        {row.checksOverdue > 0 ? <Badge variant="warning">{row.checksOverdue} SLA overdue</Badge> : null}
                        {row.missingSites > 0 ? <Badge variant="secondary">{row.missingSites} silent site</Badge> : null}
                        {row.changesRequested > 0 ? <Badge variant="secondary">{row.changesRequested} returned</Badge> : null}
                        {row.openBlockers === 0 && row.checksOverdue === 0 && row.missingSites === 0 && row.changesRequested === 0 ? (
                          <span className="text-xs text-ink-3">—</span>
                        ) : null}
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap text-right">
                      <Link
                        href={`/projects/${row.projectId}`}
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
    </div>
  );
}
