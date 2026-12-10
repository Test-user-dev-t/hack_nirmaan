import Link from "next/link";
import { formatDate, toDateOnly, type ProjectDetail, type ReportDetail, type ReportListItem } from "@nirman/shared";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { apiGet } from "@/lib/api-server";
import { DownloadLinks } from "./download-links";
import { ReportDuesPanel } from "./report-dues-panel";
import { ReportGenerator } from "./report-generator";
import { ReportIssueControls } from "./report-issue-panel";

/** The calendar month before today, as a sensible first choice. */
function lastMonth(): { periodStart: string; periodEnd: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  return { periodStart: toDateOnly(start), periodEnd: toDateOnly(end) };
}

export async function ReportsSection({
  projectId,
  canGenerate,
  fromReport,
}: {
  projectId: string;
  canGenerate: boolean;
  /** An earlier version whose period and wording start the new report. */
  fromReport?: string;
}) {
  const base = `/api/projects/${encodeURIComponent(projectId)}`;
  const [{ reports }, { project }, earlier] = await Promise.all([
    apiGet<{ reports: ReportListItem[] }>(`${base}/reports`),
    apiGet<{ project: ProjectDetail }>(base),
    canGenerate && fromReport
      ? apiGet<{ report: ReportDetail }>(`${base}/reports/${encodeURIComponent(fromReport)}`).then((r) => r.report).catch(() => null)
      : Promise.resolve(null),
  ]);
  const grants = project.funding.map((f) => ({ id: f.grantId, label: `${f.partnerName}: ${f.grantTitle}` }));
  return (
    <div className="space-y-6">
      {canGenerate ? (
        <Link href="/partners/reports" className={buttonVariants({ variant: "outline", size: "sm" })}>Reports due across projects</Link>
      ) : null}
      <ReportDuesPanel projectId={projectId} grants={grants} canManage={canGenerate} />
      {canGenerate ? (
        <Card>
          <CardHeader>
            <CardTitle>{earlier ? `New version of the ${formatDate(earlier.periodStart)} to ${formatDate(earlier.periodEnd)} report` : "New donor report"}</CardTitle>
            <CardDescription>
              Uses approved updates only. Photos appear only when consent was given. You can change the wording before generating.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReportGenerator
              key={earlier?.id ?? "new"}
              projectId={projectId}
              defaultPeriod={earlier ? { periodStart: earlier.periodStart, periodEnd: earlier.periodEnd } : lastMonth()}
              startFrom={earlier ? { versionNo: earlier.versionNo, edits: earlier.data.edits ?? {} } : undefined}
            />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Report history</CardTitle>
          <CardDescription>Every generated report is kept as a fixed snapshot.</CardDescription>
        </CardHeader>
        {reports.length === 0 ? (
          <CardContent>
            <EmptyState icon={FileText} title="No reports generated yet" description="Choose a period above, preview it, then generate the report." />
          </CardContent>
        ) : (
          <CardContent>
            <ul aria-label="Generated reports" className="grid gap-3 xl:grid-cols-2">
              {reports.map((report) => {
                const period = `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;
                return (
                  <li key={report.id} className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-3">
                    <p><Link href={`/projects/${projectId}/reports/${report.id}`} className="font-semibold text-indigo-700 underline">{period}</Link></p>
                    <p className="text-sm text-slate-600">Version {report.versionNo} · {report.generatedByName} · {formatDate(report.generatedAt)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <ReportIssueControls snapshotId={report.id} periodLabel={period} versionNo={report.versionNo}
                        issuedAt={report.issue?.issuedAt ?? null} canManage={canGenerate} />
                      <DownloadLinks projectId={projectId} reportId={report.id} label={`${period} version ${report.versionNo}`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
