import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText } from "lucide-react";
import { formatDate } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { PortalReport, PortalReportPage, QuestionStatus } from "./types";

const questionLabels: Record<QuestionStatus, string> = {
  none: "No questions yet",
  awaiting_reply: "Waiting for Nirmaan",
  reply_available: "Reply from Nirmaan",
};

export function QuestionBadge({ status }: { status: QuestionStatus }) {
  return <Badge variant={status === "reply_available" ? "info" : "secondary"}>{questionLabels[status]}</Badge>;
}

export function reportPeriod(report: PortalReport) {
  return `${formatDate(report.periodStart)} to ${formatDate(report.periodEnd)}`;
}

export function ReportList({ result, path, cursor }: { result: PortalReportPage; path: string; cursor?: string }) {
  if (!result.reports.length && !cursor) return (
    <EmptyState icon={FileText} title="No reports issued yet" description="Reports will appear here once Nirmaan shares them with you." />
  );
  return (
    <div className="space-y-4">
      {result.reports.length ? (
        <ul className="space-y-3">
          {result.reports.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 [overflow-wrap:anywhere]">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-slate-900">{report.projectName}</p>
                <p className="text-sm text-slate-600">{reportPeriod(report)}</p>
                <p className="text-sm text-slate-600">Version {report.versionNo} · Issued {formatDate(report.issuedOn)}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {report.acknowledgedAt ? <Badge variant="success">Acknowledged</Badge> : <Badge variant="warning">Awaiting acknowledgement</Badge>}
                  {report.questionStatus !== "none" ? <QuestionBadge status={report.questionStatus} /> : null}
                </div>
              </div>
              <Link href={`/portal/reports/${report.id}`} className={buttonVariants({ variant: "outline" })}>
                Read report<span className="sr-only"> for {report.projectName}, {reportPeriod(report)}, version {report.versionNo}</span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-600">There are no reports on this page.</p>}
      {cursor || result.page.nextCursor ? (
        <nav aria-label="Report pages" className="flex flex-wrap gap-2 print:hidden">
          {cursor ? <Link href={path} className={buttonVariants({ variant: "outline" })}><ArrowLeft aria-hidden="true" /> First page</Link> : null}
          {result.page.nextCursor ? (
            <Link href={`${path}?cursor=${encodeURIComponent(result.page.nextCursor)}`} className={buttonVariants({ variant: "outline" })}>
              Older reports <ArrowRight aria-hidden="true" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
