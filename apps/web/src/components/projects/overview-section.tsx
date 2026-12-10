import { CalendarRange, Flag, Landmark, Target } from "lucide-react";
import { formatAmount, formatDate, type ProjectDetail } from "@nirman/shared";
import { formatCurrencyTotals } from "@/components/partners/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";

function timeElapsed(project: ProjectDetail): number {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.endDate).getTime();
  if (end <= start) return 0;
  return Math.round(Math.min(1, Math.max(0, (Date.now() - start) / (end - start))) * 100);
}

function fundingTotals(project: ProjectDetail): string {
  return formatCurrencyTotals(project.funding.map((row) => ({ currency: row.currency, amount: row.amount })));
}

export function OverviewSection({ project }: { project: ProjectDetail }) {
  const overdue = project.milestones.filter((m) => m.status === "overdue").length;
  const elapsed = timeElapsed(project);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Time elapsed" value={`${elapsed}%`} icon={CalendarRange} tone="slate" hint={`${formatDate(project.startDate)} to ${formatDate(project.endDate)}`} />
        <StatCard label="Committed funding" value={fundingTotals(project)} icon={Landmark} tone="indigo" hint={`${project.funding.length} grant${project.funding.length === 1 ? "" : "s"}`} />
        <StatCard label="Milestones" value={project.milestones.length} icon={Flag} tone={overdue > 0 ? "red" : "slate"} hint={overdue > 0 ? `${overdue} overdue` : "None overdue"} />
        <StatCard label="KPIs tracked" value={project.kpis.length} icon={Target} tone="slate" hint="Each against its own target" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>About this project</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 text-sm lg:grid-cols-3">
          <p className="break-words leading-6 text-ink-2 lg:col-span-2">{project.description ?? <span className="text-ink-3">No description.</span>}</p>
          <dl className="space-y-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">Start date</dt>
              <dd className="font-medium text-ink">{formatDate(project.startDate)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">End date</dt>
              <dd className="font-medium text-ink">{formatDate(project.endDate)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">Funding</dt>
              {project.funding.length === 0 ? (
                <dd className="text-ink-3">No grant linked.</dd>
              ) : (
                project.funding.map((row) => (
                  <dd key={row.grantId} className="mt-1 break-words rounded-md border border-line bg-surface-2/60 px-2.5 py-1.5">
                    <span className="font-medium text-ink">{row.partnerName}</span> · {row.grantTitle}
                    <span className="figures block text-xs font-semibold text-brand-ink">{row.currency} {formatAmount(row.amount)}</span>
                  </dd>
                ))
              )}
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
