import Link from "next/link";
import { AlertTriangle, Banknote, CalendarClock, FolderOpen } from "lucide-react";
import {
  FUND_ORIGIN_LABELS,
  formatAmount,
  type DashboardSummary,
  type FunderPortfolio,
  type FundOrigin,
  type ProgramRollup,
  type ProjectListItem,
} from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { formatCurrencyTotals } from "@/components/partners/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";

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
    <Card className="border-stone-200 shadow-none">
      <CardHeader><CardTitle>Programme grant allocation</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {!groups.size && <EmptyState icon={Banknote} title="No programme allocations yet" />}
        {[...groups.entries()].map(([key, group]) => {
          const total = [...group.amounts.values()].reduce((sum, amount) => sum + amount, 0);
          return (
            <section key={key} aria-label={`${FUND_ORIGIN_LABELS[group.origin]} allocation in ${group.currency}`} className="space-y-3">
              <p className="text-xs font-semibold text-slate-600">
                {FUND_ORIGIN_LABELS[group.origin]} · {group.currency} {formatAmount((total / 100).toFixed(2))}
              </p>
              <ul className="space-y-3">
                {programs.map(({ program }) => {
                  const amount = group.amounts.get(program.id);
                  if (!amount) return null;
                  const percent = (amount / total) * 100;
                  return (
                    <li key={program.id} className="space-y-1.5">
                      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                        <span className="min-w-0 break-words">{program.name}</span>
                        <span className="font-medium tabular-nums">
                          {group.currency} {formatAmount((amount / 100).toFixed(2))} ({Math.round(percent)}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-stone-100" aria-hidden="true">
                        <div className="h-full rounded-full bg-[#126967]" style={{ width: `${percent}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function LeadershipOverview({
  dashboard,
  projects,
  portfolio,
  programs,
}: {
  dashboard: DashboardSummary;
  projects: ProjectListItem[];
  portfolio: FunderPortfolio;
  programs: ProgramRollup[];
}) {
  const active = projects.filter((project) => project.status === "ACTIVE");
  const partners = new Set(active.flatMap((project) => project.partners));
  const money = portfolio.funders.flatMap((funder) => funder.money);
  const sanctioned = (origin: FundOrigin) => formatCurrencyTotals(
    money.filter((row) => row.fundOrigin === origin).map((row) => ({ currency: row.currency, amount: row.committed })),
    "—",
  );

  return (
    <>
      <PageHeader
        title="Organisation portfolio oversight"
        description="Portfolio health, CSR grant allocations and projects requiring executive intervention."
      />
      <section aria-label="Portfolio summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active CSR projects"
          value={active.length}
          icon={FolderOpen}
          hint={`Across ${partners.size} ${partners.size === 1 ? "partner" : "partners"}`}
        />
        <Card className="space-y-2 border-stone-200 p-4 shadow-none sm:p-5">
          <h2 className="text-sm font-medium text-slate-600">Total sanctioned</h2>
          {!money.length && <p className="text-sm text-slate-600">No grants yet</p>}
          {(["DOMESTIC", "FCRA"] as const).filter((origin) => money.some((row) => row.fundOrigin === origin)).map((origin) => (
            <div key={origin}>
              <p className="break-words text-lg font-semibold tracking-tight tabular-nums">{sanctioned(origin)}</p>
              <p className="text-xs text-slate-600">{FUND_ORIGIN_LABELS[origin]}</p>
            </div>
          ))}
        </Card>
        <StatCard label="Overdue milestones" value={dashboard.counts.overdueMilestones} icon={CalendarClock} tone="amber" />
        <StatCard label="Needs intervention" value={dashboard.needsAttention.length} icon={AlertTriangle} tone="red" />
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <GrantAllocation programs={programs} />
        <Card className="min-w-0 border-stone-200 shadow-none">
          <CardHeader><CardTitle>Projects requiring executive intervention</CardTitle></CardHeader>
          <CardContent>
            {!dashboard.needsAttention.length ? (
              <EmptyState
                icon={FolderOpen}
                title={projects.length ? "No projects require intervention" : "No projects yet"}
              />
            ) : (
              <ul className="space-y-3">
                {dashboard.needsAttention.map((project) => (
                  <li key={project.id} className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link href={`/projects/${encodeURIComponent(project.id)}`} className="min-w-0 break-words text-sm font-semibold text-indigo-700 hover:underline">
                        {project.name}
                      </Link>
                      <HealthChip status={project.status} />
                    </div>
                    {project.partners.length > 0 && <p className="break-words text-xs text-slate-600">{project.partners.join(" · ")}</p>}
                    <ul className="space-y-1 text-sm text-slate-700">
                      {project.reasons.map((reason, index) => <li key={index} className="break-words">{reason}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
