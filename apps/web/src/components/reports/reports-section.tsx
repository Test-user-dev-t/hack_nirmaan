import Link from "next/link";
import { formatDate, toDateOnly, type ReportListItem } from "@nirman/shared";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { DownloadLinks } from "./download-links";
import { ReportGenerator } from "./report-generator";

/** The calendar month before today, as a sensible first choice. */
function lastMonth(): { periodStart: string; periodEnd: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  return { periodStart: toDateOnly(start), periodEnd: toDateOnly(end) };
}

export async function ReportsSection({ projectId, canGenerate }: { projectId: string; canGenerate: boolean }) {
  const { reports } = await apiGet<{ reports: ReportListItem[] }>(`/api/projects/${encodeURIComponent(projectId)}/reports`);
  return (
    <div className="space-y-6">
      {canGenerate ? (
        <Card>
          <CardHeader>
            <CardTitle>New donor report</CardTitle>
            <CardDescription>Uses approved updates only. Photos appear only when consent was given.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReportGenerator projectId={projectId} defaultPeriod={lastMonth()} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Report history</CardTitle>
          <CardDescription>Every generated report is kept as a fixed snapshot.</CardDescription>
        </CardHeader>
        <CardContent>
          {reports.length === 0 ? (
            <EmptyState icon={FileText} title="No reports generated yet" description="Choose a period above, preview it, then generate the report." />
          ) : (
            <ul className="divide-y divide-slate-200">
              {reports.map((report) => {
                const period = `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;
                return (
                  <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <Link href={`/projects/${projectId}/reports/${report.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                        {period}, version {report.versionNo}
                      </Link>
                      <p className="text-slate-600">
                        {report.generatedByName}, {formatDate(report.generatedAt)}
                      </p>
                    </div>
                    <DownloadLinks projectId={projectId} reportId={report.id} label={`${period} version ${report.versionNo}`} />
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
