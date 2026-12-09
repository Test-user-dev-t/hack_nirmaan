import { formatAmount, formatDate, type ProjectDetail } from "@nirman/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function OverviewSection({ project }: { project: ProjectDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>About this project</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 text-sm lg:grid-cols-3">
        <p className="break-words leading-6 text-slate-700 lg:col-span-2">{project.description ?? <span className="text-slate-500">No description.</span>}</p>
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
              <dd className="text-slate-500">No grant linked.</dd>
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
  );
}
