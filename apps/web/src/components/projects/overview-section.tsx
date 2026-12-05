import { CalendarRange, Flag, Landmark, Target } from "lucide-react";
import { formatAmount, formatDate, type ProjectDetail } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";

function timeElapsed(project: ProjectDetail): number {
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.endDate).getTime();
  if (end <= start) return 0;
  return Math.round(Math.min(1, Math.max(0, (Date.now() - start) / (end - start))) * 100);
}

function fundingTotals(project: ProjectDetail): string {
  const byCurrency = new Map<string, number>();
  for (const row of project.funding) byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + Number(row.amount));
  if (byCurrency.size === 0) return "None";
  return [...byCurrency].map(([currency, amount]) => `${currency} ${formatAmount(String(amount))}`).join(" + ");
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
          <p className="break-words leading-6 text-slate-700 lg:col-span-2">{project.description ?? "No description."}</p>
          <dl className="space-y-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Start date</dt>
              <dd className="font-medium text-slate-900">{formatDate(project.startDate)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">End date</dt>
              <dd className="font-medium text-slate-900">{formatDate(project.endDate)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Funding</dt>
              {project.funding.length === 0 ? (
                <dd>No grant linked.</dd>
              ) : (
                project.funding.map((row) => (
                  <dd key={row.grantId} className="break-words">
                    <span className="font-medium text-slate-900">{row.partnerName}</span>: {row.grantTitle},{" "}
                    <span className="tabular-nums">{row.currency} {formatAmount(row.amount)}</span>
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
