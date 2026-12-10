import Link from "next/link";
import { ArrowLeft, Download, MessageSquare, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IssuedReportContent } from "@/components/portal/issued-report";
import { ReportFeedback } from "@/components/portal/report-feedback";
import type { IssuedReport } from "@/components/portal/types";
import { getPortalData } from "../../data";

export default async function DonorReportPage({ params }: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await params;
  const id = encodeURIComponent(reportId);
  const { report } = await getPortalData<{ report: IssuedReport }>(`/api/donor/reports/${id}`);
  const hasAcknowledged = report.thread.acknowledgements.length > 0;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label="Report navigation" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-indigo-700 [[data-theme=dark]_&]:text-indigo-200 print:hidden">
        <Link href="/portal/reports" className="inline-flex items-center gap-1 underline underline-offset-4"><ArrowLeft size={16} aria-hidden="true" /> All issued reports</Link>
        <Link href={`/portal/projects/${report.projectId}`} className="underline underline-offset-4">Project details</Link>
      </nav>
      <div className="flex flex-wrap gap-2 print:hidden">
        {!hasAcknowledged ? (
          <Link href="#acknowledgement" className={buttonVariants()}><CheckCircle2 aria-hidden="true" /> Acknowledge report</Link>
        ) : null}
        <Link href="#questions" className={buttonVariants({ variant: hasAcknowledged ? "default" : "outline" })}><MessageSquare aria-hidden="true" /> {report.questionStatus === "reply_available" ? "Read Nirmaan’s reply" : "Questions"}</Link>
        <a href={`/api/donor/reports/${id}/download?format=pdf`} className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" /> Download PDF</a>
        <a href={`/api/donor/reports/${id}/download?format=xlsx`} className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" /> Download Excel</a>
      </div>
      <IssuedReportContent report={report} />
      <ReportFeedback reportId={report.id} thread={report.thread} questionStatus={report.questionStatus} />
    </div>
  );
}
