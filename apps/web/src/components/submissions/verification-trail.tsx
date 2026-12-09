import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { CheckCircle2, Clock, FileCheck2, GitBranch, LayoutDashboard, RotateCcw, Send } from "lucide-react";
import { formatDate, type ReportListItem, type SubmissionDetail } from "@nirman/shared";
import { cn } from "@/lib/utils";

type Tone = "done" | "warning" | "pending";

interface TrailStep {
  key: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  detail?: React.ReactNode;
  when?: string;
}

const DOT: Record<Tone, string> = {
  done: "bg-success-muted text-success ring-success",
  warning: "bg-warning-muted text-warning-text ring-warning-text",
  pending: "bg-card text-muted-foreground ring-border",
};

const overlaps = (a: { periodStart: string; periodEnd: string }, b: { periodStart: string; periodEnd: string }) =>
  a.periodStart <= b.periodEnd && a.periodEnd >= b.periodStart;

function evidenceLine(item: SubmissionDetail): string {
  const photos = item.evidence.length;
  const consented = item.evidence.filter((p) => p.consentForReports).length;
  const figures = `${item.values.length} ${item.values.length === 1 ? "figure" : "figures"}`;
  if (photos === 0) return `${figures}, no photos`;
  return `${figures}, ${photos} ${photos === 1 ? "photo" : "photos"} (${consented} with consent for reports)`;
}

/** Every step this update went through, oldest first, so anyone can see why a figure can be trusted. */
function buildSteps(item: SubmissionDetail, reports: ReportListItem[] | null, link: (id: string) => string, reportLink: (id: string) => string): TrailStep[] {
  const steps: TrailStep[] = [
    {
      key: "sent",
      icon: Send,
      tone: "done",
      title: `Sent by ${item.submittedByName}`,
      when: item.submittedAt,
      detail: (
        <>
          {evidenceLine(item)}
          {item.supersedesId ? (
            <>
              {". "}Corrects an{" "}
              <Link href={link(item.supersedesId)} className="font-medium text-primary underline">
                earlier update
              </Link>
            </>
          ) : null}
        </>
      ),
    },
  ];

  const reviewsOldestFirst = [...item.reviews].reverse();
  for (const review of reviewsOldestFirst) {
    const approved = review.decision === "APPROVED";
    steps.push({
      key: review.id,
      icon: approved ? CheckCircle2 : RotateCcw,
      tone: approved ? "done" : "warning",
      title: `${approved ? "Approved" : "Changes requested"} by ${review.reviewerName}`,
      when: review.decidedAt,
      detail: review.comment ? <span className="italic">&ldquo;{review.comment}&rdquo;</span> : undefined,
    });
  }

  if (item.supersededById) {
    steps.push({
      key: "corrected",
      icon: GitBranch,
      tone: "warning",
      title: "Replaced by a correction",
      detail: (
        <>
          The{" "}
          <Link href={link(item.supersededById)} className="font-medium text-primary underline">
            newer update
          </Link>{" "}
          is the one that counts.
        </>
      ),
    });
    return steps;
  }

  if (item.state === "submitted") {
    steps.push({ key: "waiting", icon: Clock, tone: "pending", title: "Waiting for review", detail: "Not counted anywhere until it is approved." });
    return steps;
  }
  if (item.state === "changes_requested") {
    steps.push({ key: "fix", icon: Clock, tone: "pending", title: "Waiting for a correction", detail: "Not counted anywhere until a corrected update is approved." });
    return steps;
  }

  const approvedAt = item.reviews[0]?.decidedAt ?? item.submittedAt;
  steps.push({ key: "counted", icon: LayoutDashboard, tone: "done", title: "Counted in project progress", detail: "Dashboard and KPI figures include it." });

  if (reports === null) return steps;
  const covering = reports
    .filter((r) => overlaps(r, item) && r.generatedAt >= approvedAt)
    .sort((a, b) => a.generatedAt.localeCompare(b.generatedAt));
  if (covering.length === 0) {
    steps.push({ key: "report", icon: FileCheck2, tone: "pending", title: "Not in a donor report yet", detail: "It will be included in the next report that covers this period." });
  }
  for (const report of covering) {
    steps.push({
      key: report.id,
      icon: FileCheck2,
      tone: "done",
      title: `In donor report, version ${report.versionNo}`,
      when: report.generatedAt,
      detail: (
        <Link href={reportLink(report.id)} className="font-medium text-primary underline">
          {formatDate(report.periodStart)} to {formatDate(report.periodEnd)}
        </Link>
      ),
    });
  }
  return steps;
}

/**
 * The chain from field to funder for one update: sent, reviewed, corrected, counted, reported.
 * `reports` is null when this person cannot see the project's reports.
 */
export function VerificationTrail({
  projectId,
  item,
  reports,
}: {
  projectId: string;
  item: SubmissionDetail;
  reports: ReportListItem[] | null;
}) {
  const steps = buildSteps(
    item,
    reports,
    (id) => `/projects/${projectId}/submissions/${id}`,
    (id) => `/projects/${projectId}/reports/${id}`
  );
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-muted">
      {steps.map((step) => (
        <li key={step.key} className="relative flex gap-3">
          <span className={cn("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1", DOT[step.tone], step.tone === "pending" && "border border-dashed border-border ring-0")}>
            <step.icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 pt-1 text-sm">
            <p className={cn("font-medium", step.tone === "pending" ? "text-muted-foreground" : "text-foreground")}>
              {step.title}
              {step.tone === "pending" ? <span className="sr-only"> (not yet)</span> : null}
            </p>
            {step.when ? <p className="text-xs text-muted-foreground">{formatDate(step.when)}</p> : null}
            {step.detail ? <p className="mt-0.5 break-words text-muted-foreground">{step.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
