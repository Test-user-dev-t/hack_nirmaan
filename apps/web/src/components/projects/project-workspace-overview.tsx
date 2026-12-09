import Link from "next/link";
import { BarChart3, Construction, Flag, Target, Wallet } from "lucide-react";
import {
  formatAmount, formatDate,
  type CommentsResponse, type KpiProgress, type ProjectDetail, type ProjectMoney, type SubmissionListItem,
} from "@nirman/shared";
import { formatCurrencyTotals } from "@/components/partners/money";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { OverviewSection } from "./overview-section";
import { ProjectSectionLink } from "./project-section-link";
import { TeamSection } from "./team-section";

function money(currency: string, amount: string) {
  return `${currency === "INR" ? "₹" : `${currency} `}${formatAmount(amount)}`;
}

function Figure({ label, kpi, icon }: { label: string; kpi: KpiProgress | undefined; icon: typeof Target }) {
  return (
    <StatCard
      label={label}
      icon={icon}
      value={kpi ? `${formatAmount(kpi.achieved)}${kpi.target === null ? "" : ` of ${formatAmount(kpi.target)}`}` : "—"}
      hint={kpi ? `${kpi.name}${kpi.percentOfTarget === null ? "" : ` · ${kpi.percentOfTarget}% of target`}` : "No indicator configured"}
      tone="indigo"
    />
  );
}

export function ProjectWorkspaceOverview({ project, kpis, finances, comments, submissions }: {
  project: ProjectDetail;
  kpis: KpiProgress[];
  finances: ProjectMoney;
  comments: CommentsResponse;
  submissions: SubmissionListItem[];
}) {
  const path = `/projects/${encodeURIComponent(project.id)}`;
  const activeBlockers = comments.comments.filter((comment) => comment.isBlocker && !comment.resolvedAt);
  const nextMilestones = project.milestones.filter((milestone) => milestone.status !== "overdue").slice(0, 3);
  const evidence = submissions.filter((update) => update.state === "approved" && update.photoCount > 0).slice(0, 3);
  const allocations = formatCurrencyTotals(project.funding, "None");
  const commitments = project.kpis.flatMap((kpi) => kpi.current ? [{ kpi, version: kpi.current }] : []);

  return (
    <div className="space-y-4">
      {activeBlockers[0] ? (
        <Alert variant="warning" title={activeBlockers.length === 1 ? "Active blocker" : `${activeBlockers.length} active blockers`}>
          <p>{activeBlockers[0].body}</p>
          <ProjectSectionLink href={`${path}?tab=milestones#discussion`} className="font-semibold underline">View blocker details</ProjectSectionLink>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure label="Execution progress" icon={Construction} kpi={kpis.find((kpi) => kpi.type === "ACTIVITY")} />
        <Figure label="Output achievement" icon={BarChart3} kpi={kpis.find((kpi) => kpi.type === "OUTPUT")} />
        <Figure label="Outcome achievement" icon={Target} kpi={kpis.find((kpi) => kpi.type === "OUTCOME")} />
        <StatCard label="Financial utilization" icon={Wallet} value={money(finances.currency, finances.spent)} hint={`Reported spend · ${money(finances.currency, finances.received)} received · ${allocations} sanctioned`} tone="indigo" />
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader actions={<ProjectSectionLink href={`${path}?tab=commitments`} className="text-sm font-semibold text-primary hover:underline">Manage commitments</ProjectSectionLink>}>
            <CardTitle>Key donor commitments</CardTitle>
            <CardDescription>Approved actuals, plan to date, and the current target.</CardDescription>
          </CardHeader>
          {commitments.length ? (
            <Table caption="Key donor commitments">
              <THead><tr><TH>Commitment</TH><TH>Actual</TH><TH>Plan</TH><TH>Target</TH><TH>Deadline</TH></tr></THead>
              <TBody>
                {commitments.map(({ kpi, version }) => {
                  const figure = kpis.find((item) => item.kpiId === kpi.id);
                  return (
                    <TR key={kpi.id}>
                      <TD className="font-medium">{kpi.name}<span className="block text-xs text-muted-foreground">{kpi.unit}</span></TD>
                      <TD className="tabular-nums">{figure ? formatAmount(figure.achieved) : "—"}</TD>
                      <TD className="tabular-nums">{figure?.planned ? formatAmount(figure.planned) : "—"}</TD>
                      <TD className="tabular-nums">{formatAmount(version.targetValue)}</TD>
                      <TD className="whitespace-nowrap tabular-nums">{formatDate(version.deadline)}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          ) : <CardContent><p className="text-sm text-muted-foreground">No donor commitments yet.</p></CardContent>}
        </Card>
        <Card>
          <CardHeader actions={<ProjectSectionLink href={`${path}?tab=milestones`} className="text-sm font-semibold text-primary hover:underline">View all</ProjectSectionLink>}>
            <CardTitle>Upcoming milestones</CardTitle>
          </CardHeader>
          <CardContent>
            {nextMilestones.length ? (
              <ul className="space-y-3">
                {nextMilestones.map((milestone) => (
                  <li key={milestone.id} className="flex items-start gap-2 rounded-lg border border-border p-3 text-sm">
                    <Flag className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div><p className="break-words font-medium">{milestone.title}</p><p className="text-xs text-muted-foreground">Due {formatDate(milestone.targetDate)}</p></div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No upcoming milestones.</p>}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader actions={<ProjectSectionLink href={`${path}?tab=evidence`} className="text-sm font-semibold text-primary hover:underline">Open evidence library</ProjectSectionLink>}>
          <CardTitle>Verified field evidence</CardTitle>
        </CardHeader>
        <CardContent>
          {evidence.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {evidence.map((update) => (
                <li className="rounded-lg border border-border p-3 text-sm" key={update.id}>
                  <Link href={`${path}/submissions/${update.id}`} className="font-semibold text-primary hover:underline">{formatDate(update.periodStart)} – {formatDate(update.periodEnd)}</Link>
                  <p className="mt-1 text-muted-foreground">{update.photoCount} {update.photoCount === 1 ? "photo" : "photos"} · {update.submittedByName}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No photos in approved updates yet.</p>}
        </CardContent>
      </Card>
      <OverviewSection project={project} />
      <div id="team" className="scroll-mt-6 space-y-2">
        <h2 className="font-semibold">Project team</h2>
        <TeamSection project={project} />
      </div>
    </div>
  );
}
