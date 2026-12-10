import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  History,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import {
  CHECK_ESCALATION_DAYS,
  formatDate,
  type AuditLogEntry,
  type CheckQueueItem,
  type DashboardSummary,
  type OpsOverview,
  type PeopleOptions,
  type Role,
} from "@nirman/shared";
import { Meter, SegmentedBar } from "@/components/charts/figures";
import { HealthCard, TargetsChart } from "@/components/dashboard/overview";
import { ROLE_NAMES } from "@/components/layout/nav-items";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { formatCount, formatLongDate, greeting } from "@/lib/format";

function roleCounts(people: PeopleOptions) {
  const counts: Record<Role, number> = {
    admin: 0,
    partnership: 0,
    ops: 0,
    field: 0,
    donor: 0,
  };
  let active = 0;
  let disabled = 0;
  for (const s of people.staff) {
    if (s.disabledAt) {
      disabled += 1;
    } else {
      active += 1;
      counts[s.role] += 1;
    }
  }
  for (const p of people.people) {
    if (p.disabledAt) {
      disabled += 1;
    } else {
      active += 1;
      counts[p.role] += 1;
    }
  }
  const unassignedStaff = people.staff.filter((s) => !s.disabledAt && s.role !== "admin" && s.projectCount === 0).length;
  return { counts, active, disabled, total: active + disabled, unassignedStaff };
}

/**
 * Admin governance overview: escalation SLA status, open blockers,
 * user/role metrics, and recent audit trail.
 */
export function AdminDashboard({
  firstName,
  summary,
  ops,
  checks,
  people,
  auditEntries,
}: {
  firstName: string;
  summary: DashboardSummary;
  ops: OpsOverview | null;
  checks: CheckQueueItem[];
  people: PeopleOptions;
  auditEntries: AuditLogEntry[];
}) {
  const escalatedChecks = checks.filter((c) => c.escalated);
  const totalBlockers = ops ? ops.projects.reduce((sum, p) => sum + p.openBlockers, 0) : 0;
  const silentSites = ops ? ops.projects.reduce((sum, p) => sum + p.sitesNotReported.length, 0) : 0;
  const users = roleCounts(people);

  const attentionCount = summary.needsAttention.length;
  const onTrackCount = Math.max(0, summary.projects.length - attentionCount);
  const escalationUrgent = escalatedChecks.length + totalBlockers;

  const roleSegments = [
    { key: "field", label: ROLE_NAMES.field, count: users.counts.field, color: "var(--brand)", dot: "bg-brand" },
    { key: "ops", label: ROLE_NAMES.ops, count: users.counts.ops, color: "var(--ok)", dot: "bg-ok" },
    { key: "partnership", label: ROLE_NAMES.partnership, count: users.counts.partnership, color: "var(--warn)", dot: "bg-warn" },
    { key: "donor", label: ROLE_NAMES.donor, count: users.counts.donor, color: "var(--info)", dot: "bg-info" },
    { key: "admin", label: ROLE_NAMES.admin, count: users.counts.admin, color: "var(--quiet)", dot: "bg-quiet" },
  ];

  return (
    <>
      <PageHeader
        eyebrow={`${formatLongDate(summary.today)} · GOVERNANCE`}
        title={`${greeting()}, ${firstName}`}
        description="Escalation queues, user access, and organisation audit activity."
        actions={
          <>
            <Link href="/escalations" className={buttonVariants({ variant: escalationUrgent > 0 ? "default" : "outline" })}>
              <AlertTriangle aria-hidden="true" />
              Escalations
              {escalationUrgent > 0 ? (
                <span className="figures rounded-full bg-surface/20 px-1.5 text-xs font-semibold">
                  {escalationUrgent}
                </span>
              ) : null}
            </Link>
            <Link href="/people" className={buttonVariants({ variant: "outline" })}>
              <UserPlus aria-hidden="true" />
              Manage people
            </Link>
            <Link href="/audit" className={buttonVariants({ variant: "outline" })}>
              <History aria-hidden="true" />
              Activity log
            </Link>
          </>
        }
      />

      <section aria-label="Governance figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`SLA escalations (${CHECK_ESCALATION_DAYS}d+)`}
          value={formatCount(escalatedChecks.length)}
          icon={Clock}
          tone={escalatedChecks.length > 0 ? "amber" : "emerald"}
          hint={
            escalatedChecks.length > 0
              ? "Waiting past SLA — ready for override or reassignment"
              : "All field checks within SLA"
          }
          href="/escalations"
        />
        <StatCard
          label="Open blockers & overdue"
          value={formatCount(totalBlockers + summary.counts.overdueMilestones)}
          icon={ShieldAlert}
          tone={totalBlockers + summary.counts.overdueMilestones > 0 ? "red" : "emerald"}
          hint={`${formatCount(totalBlockers)} blockers · ${formatCount(summary.counts.overdueMilestones)} overdue milestones`}
          href="/escalations"
        />
        <StatCard
          label="Active users"
          value={formatCount(users.active)}
          icon={Users}
          tone="indigo"
          hint={`${formatCount(people.staff.length)} staff · ${formatCount(people.people.length)} field & funder${users.disabled > 0 ? ` · ${users.disabled} disabled` : ""}`}
          href="/people"
        />
        <StatCard
          label="Projects & reporting"
          value={formatCount(summary.counts.projects)}
          icon={FolderKanban}
          tone={attentionCount > 0 ? "amber" : "emerald"}
          hint={`${formatCount(onTrackCount)} on track · ${formatCount(silentSites)} silent site${silentSites === 1 ? "" : "s"}`}
          href="/projects"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            actions={
              <Link href="/escalations" className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">
                Open queue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <CardTitle>Escalation status</CardTitle>
            <CardDescription>Projects flagged for overdue milestones, staleness, or blockers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/60 px-3.5 py-2.5 text-sm">
              <span className="flex items-center gap-2 font-medium text-ink">
                {escalatedChecks.length === 0 ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-ok-ink" aria-hidden="true" />
                    Zero field checks past {CHECK_ESCALATION_DAYS}-day SLA
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-warn-ink" aria-hidden="true" />
                    {formatCount(escalatedChecks.length)} check(s) awaiting SLA override
                  </>
                )}
              </span>
              <Badge variant={summary.counts.staleProjects > 0 ? "warning" : "secondary"}>
                {formatCount(summary.counts.staleProjects)} stale
              </Badge>
            </div>

            {summary.needsAttention.length === 0 ? (
              <p className="text-sm text-ink-3">Every active project is currently on schedule.</p>
            ) : (
              <ul className="divide-y divide-line">
                {summary.needsAttention.slice(0, 5).map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link href={`/projects/${row.id}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                        {row.code} · {row.name}
                      </Link>
                      {row.reasons[0] ? <p className="truncate text-xs text-ink-3">{row.reasons[0]}</p> : null}
                    </div>
                    <Badge variant={row.status === "overdue" ? "danger" : "warning"}>
                      {row.status === "overdue" ? "Overdue" : "At risk"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            actions={
              <Link href="/people" className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">
                Manage roles
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <CardTitle>People & role metrics</CardTitle>
            <CardDescription>
              {formatCount(users.active)} active across 5 access roles ({formatCount(users.disabled)} disabled).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SegmentedBar
              label="Active user distribution by role"
              segments={roleSegments.map((s) => ({
                key: s.key,
                label: s.label,
                value: s.count,
                color: s.color,
              }))}
            />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {roleSegments.map((seg) => (
                <div key={seg.key} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 text-ink-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${seg.dot}`} aria-hidden="true" />
                    {seg.label}
                  </span>
                  <span className="figures font-semibold text-ink">{formatCount(seg.count)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs text-ink-3">
                <span>Portfolio health rate</span>
                <span className="figures font-medium text-ink">
                  {formatCount(onTrackCount)} / {formatCount(summary.projects.length)} on track
                </span>
              </div>
              <Meter percent={summary.projects.length ? (onTrackCount / summary.projects.length) * 100 : 100} />
              {users.unassignedStaff > 0 ? (
                <p className="pt-1 text-xs text-warn-ink">
                  {formatCount(users.unassignedStaff)} active non-admin staff member(s) have 0 assigned projects.
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          actions={
            <Link href="/audit" className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">
              Full activity log
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <CardTitle>Recent governance & audit log</CardTitle>
          <CardDescription>Latest recorded changes across users, roles, checks, reviews, and reports.</CardDescription>
        </CardHeader>
        {auditEntries.length === 0 ? (
          <CardContent className="text-sm text-ink-3">No audit entries recorded yet.</CardContent>
        ) : (
          <Table caption="Recent audit log entries">
            <THead>
              <tr>
                <TH>When</TH>
                <TH>Actor</TH>
                <TH>Role</TH>
                <TH>Action</TH>
                <TH>Target</TH>
              </tr>
            </THead>
            <TBody>
              {auditEntries.map((entry) => (
                <TR key={entry.id}>
                  <TD className="whitespace-nowrap text-xs text-ink-3">{formatDate(entry.createdAt)}</TD>
                  <TD className="font-medium text-ink">{entry.actorName ?? entry.actorEmail ?? "System"}</TD>
                  <TD>
                    {entry.actorRole ? <Badge variant="secondary">{ROLE_NAMES[entry.actorRole]}</Badge> : "—"}
                  </TD>
                  <TD className="font-mono text-xs text-brand-ink">{entry.action}</TD>
                  <TD className="text-xs text-ink-3">
                    {entry.entityType} · {entry.entityId.slice(0, 14)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <section aria-label="Portfolio project metrics" className="grid gap-6 lg:grid-cols-2">
        <TargetsChart rows={summary.projects} />
        <HealthCard rows={summary.projects} />
      </section>
    </>
  );
}
