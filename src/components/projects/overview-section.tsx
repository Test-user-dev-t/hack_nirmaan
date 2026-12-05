import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/modules/projects/dates";
import type { ProjectDetail } from "@/modules/projects/queries";

export function OverviewSection({ project }: { project: ProjectDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Overview</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="break-words text-slate-700">{project.description ?? "No description."}</p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Start date</dt>
            <dd className="font-medium">{formatDate(project.startDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">End date</dt>
            <dd className="font-medium">{formatDate(project.endDate)}</dd>
          </div>
        </dl>
        <div>
          <h3 className="text-xs text-slate-500">Funding</h3>
          {project.funding.length === 0 ? (
            <p>No grant linked.</p>
          ) : (
            <ul className="space-y-1">
              {project.funding.map((row) => (
                <li key={row.grantId} className="break-words">
                  <span className="font-medium">{row.grant.partner.name}</span>: {row.grant.title},{" "}
                  {row.grant.currency} {row.amount.toString()}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
