import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, Minus, Sparkles } from "lucide-react";
import { ACTIVITY_STATE_LABELS, formatDate, type SubmissionDetail } from "@nirman/shared";
import { EvidenceGallery } from "@/components/submissions/evidence-gallery";
import { StateBadge } from "@/components/submissions/state-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Change, ComparedValue } from "./review-comparison";

const NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 });
const show = (value: string) => NUMBER.format(Number(value));

const CHANGE: Record<Change, { icon: LucideIcon; word: string; variant: "success" | "warning" | "secondary" | "info" }> = {
  up: { icon: ArrowUpRight, word: "Up", variant: "success" },
  down: { icon: ArrowDownRight, word: "Down", variant: "warning" },
  same: { icon: Minus, word: "Same", variant: "secondary" },
  new: { icon: Sparkles, word: "First figure", variant: "info" },
};

function ChangeBadge({ row }: { row: ComparedValue }) {
  const { icon: Icon, word, variant } = CHANGE[row.change];
  const amount = row.difference !== null && row.difference !== 0 ? ` ${NUMBER.format(Math.abs(row.difference))}` : "";
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon aria-hidden="true" />
      {word}
      {amount}
    </Badge>
  );
}

/** One update in the review queue: what changed since the last approved update, activities, notes and photos. */
export function ReviewDetail({
  projectId,
  projectName,
  projectCode,
  submission,
  baseline,
  compared,
  children,
}: {
  projectId: string;
  projectName: string;
  projectCode: string;
  submission: SubmissionDetail;
  baseline: SubmissionDetail | null;
  compared: ComparedValue[];
  /** The decision form. */
  children: React.ReactNode;
}) {
  const fullPage = `/projects/${projectId}/submissions/${submission.id}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          actions={
            <Link href={fullPage} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Full page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <div className="flex flex-wrap items-center gap-2"><p className="text-xs font-medium text-muted-foreground">{projectCode}</p><StateBadge state={submission.state} /></div>
          <h2 id="review-detail-heading" tabIndex={-1} className="text-lg font-semibold text-foreground focus:outline-none">
            {projectName}
          </h2>
          <CardDescription>
            Progress for {formatDate(submission.periodStart)} to {formatDate(submission.periodEnd)}, sent by {submission.submittedByName} on{" "}
            {formatDate(submission.submittedAt)}.
          </CardDescription>
        </CardHeader>
        {submission.supersedesId ? (
          <CardContent className="pt-0">
            <Alert variant="info">This is a correction of an earlier update. Approving it replaces the earlier figures.</Alert>
          </CardContent>
        ) : null}
      </Card>

      {children ? (
        <Card className="border-success">
          <CardHeader><CardTitle>Your decision</CardTitle></CardHeader>
          <CardContent className="pt-0">{children}</CardContent>
        </Card>
      ) : null}

      <KpiComparison baseline={baseline} compared={compared} />

      {submission.activities.length > 0 || submission.notes ? (
        <Card>
          <CardHeader>
            <CardTitle>Operations notes and activities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-0 text-sm">
            {submission.activities.length > 0 ? (
              <ul className="divide-y divide-border">
                {submission.activities.map((activity, index) => (
                  <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-foreground">{activity.title}</span>
                      {activity.note ? <span className="block text-muted-foreground">{activity.note}</span> : null}
                    </span>
                    <Badge variant={activity.state === "COMPLETED" ? "success" : activity.state === "BLOCKED" ? "danger" : "secondary"}>
                      {ACTIVITY_STATE_LABELS[activity.state]}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            {submission.notes ? (
              <blockquote className="whitespace-pre-line rounded-lg border-l-4 border-ring bg-muted px-4 py-3 text-muted-foreground">
                {submission.notes}
              </blockquote>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Supporting evidence ({submission.evidence.length})</CardTitle>
          <CardDescription>New donor reports use approved photos with recorded consent.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0"><EvidenceGallery key={submission.id} submissions={[submission]} /></CardContent>
      </Card>
    </div>
  );
}

export function KpiComparison({ baseline, compared }: { baseline: SubmissionDetail | null; compared: ComparedValue[] }) {
  const decreases = compared.filter((row) => row.change === "down").length;
  return (
    <Card className="@container">
      <CardHeader>
        <CardTitle>Side-by-side KPI verification</CardTitle>
        <CardDescription>
          {baseline
            ? `Compared with the update approved for ${formatDate(baseline.periodStart)} to ${formatDate(baseline.periodEnd)}.`
            : "There is no earlier approved update to compare with."}
          {decreases > 0 ? ` ${decreases} ${decreases === 1 ? "figure is" : "figures are"} lower than before. Check the Operations notes.` : ""}
        </CardDescription>
      </CardHeader>
      {compared.length === 0 ? (
        <CardContent className="pt-0 text-sm text-muted-foreground">No KPI figures in this update.</CardContent>
      ) : (
        <CardContent className="pt-0">
          <div className="mb-2 hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_1rem_minmax(0,1fr)_minmax(5rem,0.9fr)] items-center gap-3 px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground @min-[38rem]:grid">
            <span>KPI</span>
            <span className="text-right">Last approved</span>
            <span aria-hidden="true" />
            <span className="text-right">This update</span>
            <span>Change</span>
          </div>
          <ul className="space-y-2" aria-label="KPI figures in this update compared with the last approved update">
            {compared.map((row) => (
              <li
                key={`${row.kpiName}-${row.siteName ?? ""}`}
                className={cn(
                  "grid grid-cols-2 items-center gap-x-3 gap-y-2 rounded-xl border p-3 @min-[38rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_1rem_minmax(0,1fr)_minmax(5rem,0.9fr)]",
                  row.change === "down" ? "border-warning-text bg-warning-muted" : "border-border"
                )}
              >
                <span className="col-span-2 min-w-0 @min-[38rem]:col-span-1">
                  <span className="block font-medium text-foreground">{row.kpiName}</span>
                  <span className="block text-xs text-muted-foreground">{row.siteName ?? "All sites"}</span>
                </span>
                <span className="rounded-lg bg-muted px-3 py-2 text-left @min-[38rem]:text-right">
                  <span className="block text-[11px] text-muted-foreground @min-[38rem]:hidden">Last approved</span>
                  <span className="break-words tabular-nums text-muted-foreground">{row.previous === null ? "Not reported" : `${show(row.previous)} ${row.unit}`}</span>
                </span>
                <ArrowRight className="hidden h-4 w-4 text-muted-foreground @min-[38rem]:block" aria-hidden="true" />
                <span className="rounded-lg bg-success-muted px-3 py-2 text-left @min-[38rem]:text-right">
                  <span className="block text-[11px] text-success @min-[38rem]:hidden">This update</span>
                  <span className="break-words text-base font-semibold tabular-nums text-foreground">{show(row.value)}</span>{" "}
                  <span className="text-xs text-muted-foreground">{row.unit}</span>
                </span>
                <span className="col-span-2 @min-[38rem]:col-span-1">
                  <ChangeBadge row={row} />
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
