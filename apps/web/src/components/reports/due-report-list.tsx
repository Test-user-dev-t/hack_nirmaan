import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { formatDate, type ReportDueRow } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export interface DueReport extends ReportDueRow {
  projectName: string;
  projectCode: string;
  grantTitle: string | null;
  funderName: string | null;
  draft: { id: string; versionNo: number } | null;
  group: "overdue" | "dueSoon" | "ready" | "upcoming" | "closed";
}

export function reportGeneratorHref(projectId: string, periodStart: string, periodEnd: string) {
  const query = new URLSearchParams({ periodStart, periodEnd });
  return `/partners/reports/${encodeURIComponent(projectId)}?${query}`;
}

export function snapshotHref(projectId: string, snapshotId: string) {
  return `/projects/${encodeURIComponent(projectId)}/reports/${encodeURIComponent(snapshotId)}`;
}

export function DueReportAction({ due }: { due: DueReport }) {
  if (due.metBy) {
    return <Link className={buttonVariants({ variant: "outline", size: "sm" })}
      href={snapshotHref(due.projectId, due.metBy.snapshotId)}>Open issued report</Link>;
  }
  return due.draft ? (
    <Link className={buttonVariants({ size: "sm" })} href={snapshotHref(due.projectId, due.draft.id)}>Review and issue</Link>
  ) : (
    <Link className={buttonVariants({ size: "sm" })} href={reportGeneratorHref(due.projectId, due.periodStart, due.periodEnd)}>Open generator</Link>
  );
}

export function DueReportBadge({ due }: { due: DueReport }) {
  if (due.metBy) return <Badge variant="success">Issued {formatDate(due.metBy.issuedAt)}</Badge>;
  if (due.status === "overdue") return <Badge variant="danger">Overdue</Badge>;
  if (due.daysUntilDue === 0) return <Badge variant="warning">Due today</Badge>;
  if (due.daysUntilDue !== null && due.daysUntilDue <= 7) return <Badge variant="warning">Due in {due.daysUntilDue} {due.daysUntilDue === 1 ? "day" : "days"}</Badge>;
  return <Badge variant="secondary">Upcoming</Badge>;
}

const groups = [
  { id: "overdue", title: "Overdue", empty: "No overdue reports to generate." },
  { id: "dueSoon", title: "Due within 7 days", empty: "No reports to generate in the next 7 days." },
  { id: "ready", title: "Ready to issue", empty: "Generated reports that match an open deadline appear here." },
  { id: "upcoming", title: "Later deadlines", empty: "No later deadlines." },
] as const;

export function DueReportList({ dues }: { dues: DueReport[] }) {
  if (!dues.length) return <EmptyState icon={CalendarClock} title="No reports due" description="Schedule report deadlines from a project’s Reports tab." />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {groups.map((group) => {
        const items = dues.filter((due) => due.group === group.id);
        return (
          <Card key={group.id}>
            <CardHeader><CardTitle>{group.title} <Badge variant="secondary">{items.length}</Badge></CardTitle></CardHeader>
            <CardContent>
              {items.length === 0 ? <p className="text-sm text-slate-600">{group.empty}</p> : (
                <ul className="space-y-3">
                  {items.map((due) => (
                    <li key={due.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-semibold text-slate-900">{due.kindLabel} · {due.projectName}</p>
                        <DueReportBadge due={due} />
                      </div>
                      <p className="text-sm text-slate-600">{due.projectCode} · {due.funderName ?? "All project funders"}{due.grantTitle ? ` · ${due.grantTitle}` : ""}</p>
                      <p className="text-sm text-slate-600">{formatDate(due.periodStart)} to {formatDate(due.periodEnd)} · Due {formatDate(due.dueOn)}</p>
                      <DueReportAction due={due} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
