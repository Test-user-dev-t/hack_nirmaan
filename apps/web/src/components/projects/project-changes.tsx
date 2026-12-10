import Link from "next/link";
import { formatDate } from "@nirman/shared";
import { BlockerList } from "@/components/ops/blocker-list";
import type { ProjectWork } from "@/components/ops/work-types";
import { StateBadge } from "@/components/submissions/state-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ProjectChanges({ work }: { work: ProjectWork }) {
  const base = `/projects/${work.projectId}`;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>What changed since last week</CardTitle>
          <CardDescription>Updates sent or approved in the last seven days.</CardDescription>
        </CardHeader>
        <CardContent>
          {work.recentUpdates.length === 0 ? <p className="text-sm text-slate-600">No new submissions or approvals.</p> : (
            <ul className="divide-y divide-stone-200">
              {work.recentUpdates.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm first:pt-0">
                  <div className="min-w-0 space-y-1">
                    <Link href={`${base}/submissions/${row.id}`} className="font-medium text-blue-700 underline">
                      {row.site ? `${row.site} · ` : ""}{formatDate(row.periodStart)} to {formatDate(row.periodEnd)}
                    </Link>
                    <p className="text-slate-600">Sent {formatDate(row.submittedAt)}{row.approvedAt ? ` · Approved ${formatDate(row.approvedAt)}` : ""}</p>
                  </div>
                  {row.replaced ? <span className="text-slate-600">Corrected</span> : <StateBadge state={row.state} />}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card id="project-blockers" className="scroll-mt-24">
        <CardHeader><CardTitle>Open blockers</CardTitle></CardHeader>
        <CardContent>
          {work.blockers.length > 0 ? (
            <BlockerList blockers={work.blockers.map((blocker) => ({ ...blocker, projectId: work.projectId }))} />
          ) : <p className="text-sm text-slate-600">No open blockers for this project.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
