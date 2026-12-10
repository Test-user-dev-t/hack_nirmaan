import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, ImageIcon, Minus, Sparkles } from "lucide-react";
import { ACTIVITY_STATE_LABELS, formatDate, type SubmissionDetail } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Change, ComparedValue } from "./review-comparison";

const NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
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
  const decreases = compared.filter((row) => row.change === "down").length;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          actions={
            <Link href={fullPage} className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:text-brand-ink">
              Full page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <p className="text-xs font-medium text-ink-3">{projectCode}</p>
          <h2 id="review-detail-heading" tabIndex={-1} className="text-lg font-semibold text-ink focus:outline-none">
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

      <Card>
        <CardHeader>
          <CardTitle>Figures</CardTitle>
          <CardDescription>
            {baseline
              ? `Compared with the update approved for ${formatDate(baseline.periodStart)} to ${formatDate(baseline.periodEnd)}.`
              : "There is no earlier approved update to compare with."}
            {decreases > 0 ? ` ${decreases} ${decreases === 1 ? "figure is" : "figures are"} lower than before: check the explanation in the notes.` : ""}
          </CardDescription>
        </CardHeader>
        {compared.length === 0 ? (
          <CardContent className="pt-0 text-sm text-ink-3">No KPI figures in this update.</CardContent>
        ) : (
          <CardContent className="pt-0">
            <div className="mb-2 hidden grid-cols-[minmax(0,1.4fr)_1fr_1rem_1fr_8rem] items-center gap-3 px-3 text-xs font-medium uppercase tracking-wide text-ink-3 sm:grid">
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
                    "grid grid-cols-2 items-center gap-x-3 gap-y-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1.4fr)_1fr_1rem_1fr_8rem]",
                    row.change === "down" ? "border-warn/30 bg-warn-soft/40" : "border-line"
                  )}
                >
                  <span className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="block font-medium text-ink">{row.kpiName}</span>
                    <span className="block text-xs text-ink-3">{row.siteName ?? "All sites"}</span>
                  </span>
                  <span className="rounded-lg bg-surface-2/60 px-3 py-2 text-left sm:text-right">
                    <span className="block text-[11px] text-ink-3 sm:hidden">Last approved</span>
                    <span className="tabular-nums text-ink-3">{row.previous === null ? "None" : show(row.previous)}</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-ink-3 sm:block" aria-hidden="true" />
                  <span className="rounded-lg bg-brand-soft px-3 py-2 text-left sm:text-right">
                    <span className="block text-[11px] text-brand-ink sm:hidden">This update</span>
                    <span className="text-base font-semibold tabular-nums text-ink">{show(row.value)}</span>{" "}
                    <span className="text-xs text-ink-3">{row.unit}</span>
                  </span>
                  <span className="col-span-2 sm:col-span-1">
                    <ChangeBadge row={row} />
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        )}
      </Card>

      {submission.activities.length > 0 || submission.notes ? (
        <Card>
          <CardHeader>
            <CardTitle>Activities and notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-0 text-sm">
            {submission.activities.length > 0 ? (
              <ul className="divide-y divide-line">
                {submission.activities.map((activity, index) => (
                  <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-ink">{activity.title}</span>
                      {activity.note ? <span className="block text-ink-3">{activity.note}</span> : null}
                    </span>
                    <Badge variant={activity.state === "COMPLETED" ? "success" : activity.state === "BLOCKED" ? "danger" : "secondary"}>
                      {ACTIVITY_STATE_LABELS[activity.state]}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            {submission.notes ? (
              <blockquote className="whitespace-pre-line rounded-lg border-l-4 border-brand/40 bg-surface-2/60 px-4 py-3 text-ink-2">
                {submission.notes}
              </blockquote>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Photo evidence</CardTitle>
          <CardDescription>Only photos marked with consent can appear in donor reports.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {submission.evidence.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-3">
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              No photos with this update.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {submission.evidence.map((photo) => (
                <li key={photo.id} className="overflow-hidden rounded-lg border border-line">
                  <a href={photo.readUrl} target="_blank" rel="noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.readUrl} alt={photo.fileName} className="h-28 w-full object-cover" />
                  </a>
                  <div className="p-2">
                    <Badge variant={photo.consentForReports ? "success" : "secondary"}>
                      {photo.consentForReports ? "Consent given" : "Internal only"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="border-brand/40">
        <CardHeader>
          <CardTitle>Your decision</CardTitle>
          <CardDescription>Decisions are kept permanently. A sent-back update is fixed with a correction.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">{children}</CardContent>
      </Card>
    </div>
  );
}
