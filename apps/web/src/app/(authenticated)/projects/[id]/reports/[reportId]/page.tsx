import Link from "next/link";
import { redirect } from "next/navigation";
import { ROLES, formatDate, hasRole, idSchema, readFeatureFlags, reportWorkflowParamsSchema, type ReportDetail, type ReportWorkflowDto } from "@nirman/shared";
import { IssueReport } from "@/components/reports/issue-report";
import { DownloadLinks } from "@/components/reports/download-links";
import { ReportView } from "@/components/reports/report-view";
import { ReportWorkflowActions } from "@/components/reports/report-workflow-actions";
import { reportHasDownload, reportStatus, REPORT_STATUS_LABELS } from "@/components/reports/report-status";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { projectApi, type WorkflowReportListItem } from "@/components/workflow/endpoints";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ReportPage({ params }: { params: Promise<{ id: string; reportId: string }> }) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");
  const { id, reportId } = await params;
  const projectHref = `/projects/${encodeURIComponent(id)}`;
  const reportParams = reportWorkflowParamsSchema.safeParse({ snapshotId: reportId });
  const result = idSchema.safeParse(id).success && reportParams.success
    ? await loadWorkflow(apiGet<{ report: ReportDetail & WorkflowReportListItem }>(
      `${projectApi(id)}/reports/${encodeURIComponent(reportParams.data.snapshotId)}`
    ))
    : { state: "empty" } as const;

  if (result.state !== "ready") return <>
    <PageHeader title="Donor report" crumbs={[{ label: "Reports", href: `${projectHref}/reports` }]} />
    <WorkflowState state={result.state} empty="This report is unavailable." error="Could not load the report. Refresh to try again." />
  </>;

  const { report } = result.data;
  const workflow = await loadWorkflow(apiGet<{ reports: ReportWorkflowDto[] }>(`${projectApi(id)}/reports/workflow`));
  const periodReport = workflow.state === "ready" ? workflow.data.reports.find((item) =>
    item.periodStart === report.periodStart && item.periodEnd === report.periodEnd
  ) : undefined;
  const current = periodReport?.id === report.id ? periodReport : undefined;
  const status = current?.status ?? reportStatus(report);
  const sentAt = current?.sentToDonorAt ?? report.sentToDonorAt ?? report.issue?.issuedAt;
  const newer = periodReport && periodReport.versionNo > report.versionNo ? periodReport : undefined;
  const canShowDownload = reportHasDownload(status) && (!newer || status !== undefined);
  const canIssueLegacy = user.role === "partnership" && current?.status === "FINALISED" && !current.draftedById
    && readFeatureFlags(process.env).FEATURE_DONOR_PORTAL;

  return <>
    <div className="print:hidden">
      <PageHeader
        crumbs={[
          { label: "Projects", href: "/projects" },
          { label: report.data.project.code, href: projectHref },
          { label: "Reports", href: `${projectHref}/reports` },
          { label: `Version ${report.versionNo}` },
        ]}
        title={`Donor report, version ${report.versionNo}`}
        meta={<Badge variant="secondary">{status ? REPORT_STATUS_LABELS[status] : "Saved version"}</Badge>}
        description={<>
          Prepared by {report.generatedByName} on {formatDate(report.generatedAt)}.
          {sentAt ? ` Sent to the donor on ${formatDate(sentAt)}.` : null}
        </>}
        actions={canShowDownload ? <DownloadLinks projectId={id} reportId={report.id} label={`version ${report.versionNo}`} size="default" /> : null}
      />
    </div>
    <div className="mx-auto mb-4 w-full max-w-4xl space-y-3 empty:hidden print:hidden">
      {workflow.state === "error" || workflow.state === "forbidden" ?
        <WorkflowState state={workflow.state} empty="" error="Could not load the report’s current status." /> : null}
      {newer ? <p className="text-sm text-nirmaan-blue">
        <Link className="underline" href={`${projectHref}/reports/${encodeURIComponent(newer.id)}`}>Open the latest version</Link>
      </p> : null}
      {current?.draftedById ? <ReportWorkflowActions key={`${report.id}:${status}`} projectId={id} id={report.id} role={user.role} status={status} /> : null}
      {canIssueLegacy ? <IssueReport reportId={report.id} issue={report.issue ?? null} /> : null}
    </div>
    <ReportView data={report.data} photos={report.photos} />
  </>;
}
