import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { formatDate, type DonorReportItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DONOR_CARD, DONOR_LINK, DONOR_MUTED } from "./portal-ui";

export function IssuedReports({ reports }: { reports: DonorReportItem[] }) {
  if (reports.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No reports issued yet"
        description="Reports will appear here when Nirmaan shares them with your organisation."
      />
    );
  }

  return (
    <Card className={DONOR_CARD}>
      <ul aria-label="Issued donor reports" className="divide-y divide-border">
        {reports.map((report) => {
          const period = `${formatDate(report.periodStart)} – ${formatDate(report.periodEnd)}`;
          return (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-muted text-primary" aria-hidden="true">
                  <FileText className="size-5" />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 className="break-words text-[15px] font-semibold leading-5">{report.projectName}</h2>
                  <div className={`flex flex-wrap items-center gap-2 text-sm tabular-nums ${DONOR_MUTED}`}>
                    <span>
                      <time dateTime={report.periodStart}>{formatDate(report.periodStart)}</time>
                      {" – "}
                      <time dateTime={report.periodEnd}>{formatDate(report.periodEnd)}</time>
                    </span>
                    <Badge variant="secondary" className="bg-muted font-mono text-muted-foreground ring-border">v{report.versionNo}</Badge>
                  </div>
                  <p className={`text-xs tabular-nums ${DONOR_MUTED}`}>
                    Issued <time dateTime={report.issuedOn}>{formatDate(report.issuedOn)}</time>
                    {" · "}
                    <Link href={`/donor/projects/${encodeURIComponent(report.projectId)}`} className={DONOR_LINK} aria-label={`View project ${report.projectName}`}>
                      View project
                    </Link>
                  </p>
                </div>
              </div>
              <a
                href={`/api/donor/reports/${encodeURIComponent(report.id)}/download?format=pdf`}
                className={buttonVariants({
                  variant: "outline",
                  className: "min-h-11 w-full border-border text-primary shadow-none hover:bg-primary-muted hover:text-primary sm:w-auto",
                })}
                aria-label={`Download PDF for ${report.projectName}, ${period}, version ${report.versionNo}`}
              >
                <Download aria-hidden="true" />
                Download PDF
              </a>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
