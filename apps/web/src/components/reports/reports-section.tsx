import Link from "next/link";
import { formatDate, toDateOnly, type ProjectDetail, type PageInfo, type ReportWorkflowDto } from "@nirman/shared";
import { FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { projectApi, type WorkflowReportListItem } from "@/components/workflow/endpoints";
import { apiGet } from "@/lib/api-server";
import { DownloadLinks } from "./download-links";
import { ReportGenerator } from "./report-generator";
import { reportHasDownload, reportStatus, REPORT_STATUS_LABELS } from "./report-status";

/** The calendar month before today, as a sensible first choice. */
function lastMonth(): { periodStart: string; periodEnd: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  return { periodStart: toDateOnly(start), periodEnd: toDateOnly(end) };
}

export async function ReportsSection({ projectId, canDraft, cursor, tab = false }: {
  projectId: string;
  canDraft: boolean;
  cursor?: string;
  tab?: boolean;
}) {
  const path = projectApi(projectId);
  const projectHref = `/projects/${encodeURIComponent(projectId)}`;
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  const pageHref = tab ? `${projectHref}?tab=reports` : `${projectHref}/reports`;
  const [list, details, workflow] = await Promise.all([
    loadWorkflow(apiGet<{ reports: WorkflowReportListItem[]; page?: PageInfo }>(`${path}/reports${query}`)),
    loadWorkflow(apiGet<{ project: ProjectDetail }>(path)),
    loadWorkflow(apiGet<{ reports: ReportWorkflowDto[] }>(`${path}/reports/workflow`)),
  ]);
  if (list.state !== "ready" || details.state !== "ready") {
    const state = list.state === "forbidden" || details.state === "forbidden" ? "forbidden"
      : list.state === "error" || details.state === "error" ? "error" : "empty";
    return <WorkflowState state={state} empty="No donor reports available." error="Could not load donor reports. Refresh to try again." />;
  }
  const drafts = workflow.state === "ready"
    ? workflow.data.reports.filter((report) => report.draftedById && report.status !== "SENT")
    : [];
  const activeIds = new Set(drafts.map(({ id }) => id));
  const { page } = list.data;
  const reports = list.data.reports.filter(({ id }) => !activeIds.has(id));
  const { project } = details.data;
  return (
    <div className="min-w-0 space-y-6">
      {workflow.state === "error" || workflow.state === "forbidden" ?
        <WorkflowState state={workflow.state} empty="" error="Could not load report drafts. Refresh to try again." /> : null}
      {drafts.length ? <Card className="text-nirmaan-blue">
        <CardHeader><CardTitle>Reports in progress</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y divide-nirmaan-blue/20">
            {drafts.map((report) => (
              <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                <Link href={`${projectHref}/reports/${encodeURIComponent(report.id)}`} className="text-sm font-medium underline underline-offset-4">
                  {formatDate(report.periodStart)} to {formatDate(report.periodEnd)}
                </Link>
                <Badge variant="secondary">{REPORT_STATUS_LABELS[report.status]}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card> : null}
      <Card>
        <CardHeader actions={canDraft && workflow.state === "ready" ? <a href="#draft-report" className={buttonVariants({ className: "bg-indigo-900 hover:bg-indigo-800" })}>Draft donor report</a> : undefined}>
          <CardTitle>Reports library</CardTitle>
          <CardDescription>Donor reports for {project.name}.</CardDescription>
        </CardHeader>
        {reports.length === 0 ? (
          <CardContent>
            <EmptyState icon={FileText} title="No finalised reports yet" description="Finalised and sent versions will appear here." />
          </CardContent>
        ) : (
          <>
            <Table caption="Donor reports" keyboardScroll>
              <THead>
                <tr>
                  <TH>Report</TH>
                  <TH className={numeric}>Version</TH>
                  <TH className="hidden md:table-cell">Prepared by</TH>
                  <TH className="hidden sm:table-cell">Prepared on</TH>
                  <TH>Status and files</TH>
                </tr>
              </THead>
              <TBody>
                {reports.map((report) => {
                  const period = `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;
                  const status = reportStatus(report);
                  const sentAt = report.sentToDonorAt ?? report.issue?.issuedAt;
                  return (
                    <TR key={report.id}>
                      <TD>
                        <Link href={`${projectHref}/reports/${encodeURIComponent(report.id)}`} className="font-medium text-slate-900 hover:text-indigo-700">
                          {project.name}
                          <span className="block text-xs font-normal text-slate-600">{period}</span>
                        </Link>
                      </TD>
                      <TD className={numeric}>v{report.versionNo}</TD>
                      <TD className="hidden md:table-cell">{report.generatedByName}</TD>
                      <TD className="hidden sm:table-cell tabular-nums">{formatDate(report.generatedAt)}</TD>
                      <TD>
                        <Badge className="mb-2 whitespace-normal" variant="secondary">{status ? REPORT_STATUS_LABELS[status] : "Saved version"}</Badge>
                        {sentAt ? <p className="mb-2 text-xs">{formatDate(sentAt)}</p> : null}
                        {reportHasDownload(status) ? <DownloadLinks projectId={projectId} reportId={report.id} label={`${period} version ${report.versionNo}`} /> : null}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <div className="h-2" />
          </>
        )}
        {cursor || page?.nextCursor ? <CardContent className="flex flex-wrap gap-4 text-sm text-nirmaan-blue">
          {cursor ? <Link href={pageHref} className="underline">Latest reports</Link> : null}
          {page?.nextCursor ? <Link href={`${pageHref}${tab ? "&" : "?"}${new URLSearchParams({ reportCursor: page.nextCursor })}`} className="underline">Older reports</Link> : null}
        </CardContent> : null}
      </Card>
      {canDraft && workflow.state === "ready" ? (
        <section id="draft-report" aria-labelledby="draft-heading" className="scroll-mt-4 space-y-3">
          <h2 id="draft-heading" className="text-xl font-semibold">Draft a donor report</h2>
          <ReportGenerator projectId={projectId} projectName={project.name} partners={project.partners} defaultPeriod={lastMonth()} />
        </section>
      ) : null}
    </div>
  );
}
