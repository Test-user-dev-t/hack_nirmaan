import Link from "next/link";
import { AlertTriangle, Banknote, CalendarClock, FolderOpen } from "lucide-react";
import {
  FUND_ORIGIN_LABELS,
  type DashboardSummary,
  type FunderPortfolio,
  type FundOrigin,
  type ProgramRollup,
  type ProjectListItem,
} from "@nirman/shared";
import { dashboardCard, dashboardDivide, dashboardLink, dashboardMuted, dashboardScope, DashboardEmpty, DashboardPanel, MetricTile } from "@/components/charts/dashboard-ui";
import { HealthDistribution, ProjectHealthChip } from "@/components/charts/health-distribution";
import { ProgressBar } from "@/components/charts/progress";
import { formatCurrencyTotals, moneyLabel } from "@/components/partners/money";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

function GrantAllocation({ programs }: { programs: ProgramRollup[] }) {
  const groups = new Map<string, { currency: string; origin: FundOrigin; amounts: Map<string, number> }>();
  for (const program of programs) {
    for (const funder of program.funders) {
      const key = `${funder.currency}:${funder.fundOrigin}`;
      const group = groups.get(key) ?? { currency: funder.currency, origin: funder.fundOrigin, amounts: new Map<string, number>() };
      const amount = Math.round(Number(funder.allocated) * 100);
      if (amount <= 0) continue;
      group.amounts.set(program.program.id, (group.amounts.get(program.program.id) ?? 0) + amount);
      groups.set(key, group);
    }
  }

  return (
    <DashboardPanel title="Programme grant allocation">
      {!groups.size ? <DashboardEmpty icon={Banknote}>No programme allocations yet</DashboardEmpty> : (
        <div className="space-y-4">
          {[...groups.entries()].map(([key, group]) => {
            const origin = FUND_ORIGIN_LABELS[group.origin];
            const total = [...group.amounts.values()].reduce((sum, amount) => sum + amount, 0);
            return (
              <section key={key} aria-label={`${origin} allocation in ${group.currency}`} className="space-y-2.5">
                <h3 className={cn(dashboardMuted, "text-xs font-semibold")}>{origin} · {moneyLabel(group.currency, (total / 100).toFixed(2))}</h3>
                <ul className="space-y-2.5">
                  {programs.map(({ program }) => {
                    const amount = group.amounts.get(program.id);
                    if (!amount) return null;
                    const percent = Math.round((amount / total) * 100);
                    const value = moneyLabel(group.currency, (amount / 100).toFixed(2));
                    return (
                      <li key={program.id} className="space-y-1.5">
                        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                          <span className="min-w-0 break-words">{program.name}</span>
                          <span className="font-medium tabular-nums">{value} ({percent}%)</span>
                        </div>
                        <ProgressBar value={amount} total={total} label={`${program.name}, ${value}, ${percent}% of ${origin} allocations in ${group.currency}`} tone={1} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </DashboardPanel>
  );
}

export function LeadershipOverview({ dashboard, projects, portfolio, programs }: {
  dashboard: DashboardSummary;
  projects: ProjectListItem[];
  portfolio: FunderPortfolio;
  programs: ProgramRollup[];
}) {
  const active = projects.filter((project) => project.status === "ACTIVE");
  const partners = new Set(active.flatMap((project) => project.partners));
  const money = portfolio.funders.flatMap((funder) => funder.money);
  const origins = (["DOMESTIC", "FCRA"] as const).filter((origin) => money.some((row) => row.fundOrigin === origin));
  const statuses = new Map(dashboard.projects.map(({ id, status }) => [id, status]));

  return (
    <div className={cn(dashboardScope, "space-y-5 bg-[var(--dashboard-bg)] p-0.5")}>
      <PageHeader title={<span className="text-[var(--dashboard-ink)]">Organisation portfolio oversight</span>} />
      <section aria-label="Portfolio summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Active CSR projects" value={active.length} icon={FolderOpen}
          detail={`${partners.size} ${partners.size === 1 ? "partner" : "partners"}`} />
        <Card className={cn(dashboardCard, "space-y-2 p-3.5 sm:p-4")}>
          <h2 className={cn(dashboardMuted, "text-sm font-medium")}>Total sanctioned</h2>
          {!money.length ? <p className={cn(dashboardMuted, "text-sm")}>No grants yet</p> : null}
          {origins.map((origin) => (
            <div key={origin}>
              <p className="wrap-anywhere text-lg font-semibold tracking-tight tabular-nums">
                {formatCurrencyTotals(money.filter((row) => row.fundOrigin === origin).map((row) => ({ currency: row.currency, amount: row.committed })), "—")}
              </p>
              <p className={cn(dashboardMuted, "text-xs")}>{FUND_ORIGIN_LABELS[origin]}</p>
            </div>
          ))}
        </Card>
        <MetricTile label="Overdue milestones" value={dashboard.counts.overdueMilestones} icon={CalendarClock} href="#intervention" />
        <MetricTile label="Needs intervention" value={dashboard.needsAttention.length} icon={AlertTriangle} href="#intervention" />
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <DashboardPanel title="Portfolio health">
          <HealthDistribution statuses={active.map(({ id }) => statuses.get(id) ?? null)} />
        </DashboardPanel>
        <GrantAllocation programs={programs} />
      </div>
      <DashboardPanel id="intervention" title="Projects requiring intervention">
        {dashboard.needsAttention.length ? (
          <ul className={dashboardDivide}>
            {dashboard.needsAttention.map((project) => (
              <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <Link href={`/projects/${encodeURIComponent(project.id)}`} className={cn(dashboardLink, "text-sm")}>{project.name}</Link>
                  {project.partners.length ? <p className={cn(dashboardMuted, "break-words text-xs")}>{project.partners.join(" · ")}</p> : null}
                </div>
                <ProjectHealthChip status={project.status} />
              </li>
            ))}
          </ul>
        ) : <DashboardEmpty icon={FolderOpen}>{projects.length ? "No projects require intervention" : "No projects yet"}</DashboardEmpty>}
      </DashboardPanel>
    </div>
  );
}
