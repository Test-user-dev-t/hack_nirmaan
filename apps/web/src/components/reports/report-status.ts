import type { ReportStatus } from "@nirman/shared";
import type { WorkflowReportListItem } from "@/components/workflow/endpoints";

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted to Partnerships",
  FINALISED: "Finalised",
  SENT: "Sent to donor",
};

export function reportStatus(report: WorkflowReportListItem): ReportStatus | undefined {
  return report.issue ? "SENT" : report.status;
}

export function reportHasDownload(status: ReportStatus | undefined): boolean {
  return status === "FINALISED" || status === "SENT" || status === undefined;
}
