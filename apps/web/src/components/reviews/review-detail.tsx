import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ExternalLink, ImageIcon, Minus, Sparkles } from "lucide-react";
import { ACTIVITY_STATE_LABELS, formatDate, type SubmissionDetail } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
type Change = "up" | "down" | "same" | "new";

export interface ComparedValue {
  kpiId: string;
  siteId: string | null;
  kpiName: string;
  siteName: string | null;
  unit: string;
  aggregation: "CUMULATIVE" | "INCREMENTAL";
  value: string;
  previous: string | null;
  difference: number | null;
  change: Change;
}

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
  compared,
  children,
}: {
  projectId: string;
  projectName: string;
  projectCode: string;
  submission: SubmissionDetail;
  compared: ComparedValue[];
  /** The decision form. */
  children: React.ReactNode;
}) {
  const fullPage = `/projects/${projectId}/submissions/${submission.id}`;
  const decreases = compared.filter((row) => row.change === "down" && row.aggregation === "CUMULATIVE").length;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          actions={
            <Link href={fullPage} className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:text-indigo-900">
              Full page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <p className="text-xs font-medium text-slate-500">{projectCode}</p>
          <h2 id="review-detail-heading" tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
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
            Each figure is compared with the last approved value for the same KPI and site through this period.
            {decreases > 0 ? ` ${decreases} ${decreases === 1 ? "cumulative figure is" : "cumulative figures are"} lower than before. Check the explanation in the notes.` : ""}
          </CardDescription>
        </CardHeader>
        {compared.length === 0 ? (
          <CardContent className="pt-0 text-sm text-slate-500">No KPI figures in this update.</CardContent>
        ) : (
          <CardContent className="pt-0">
            <div className="mb-2 hidden grid-cols-[minmax(0,1.4fr)_1fr_1rem_1fr_8rem] items-center gap-3 px-3 text-xs font-medium uppercase tracking-wide text-slate-500 xl:grid">
              <span>KPI</span>
              <span className="text-right">Last approved</span>
              <span aria-hidden="true" />
              <span className="text-right">This update</span>
              <span>Change</span>
            </div>
            <ul className="space-y-2" aria-label="KPI figures in this update compared with the last approved update">
              {compared.map((row) => (
                <li
                  key={`${row.kpiId}-${row.siteId ?? ""}`}
                  className={cn(
                    "grid grid-cols-2 items-center gap-x-3 gap-y-2 rounded-xl border p-3 xl:grid-cols-[minmax(0,1.4fr)_1fr_1rem_1fr_8rem]",
                    row.change === "down" ? "border-amber-200 bg-amber-50/40" : "border-slate-200"
                  )}
                >
                  <span className="col-span-2 min-w-0 xl:col-span-1">
                    <span className="block font-medium text-slate-900">{row.kpiName}</span>
                    <span className="block text-xs text-slate-500">{row.siteName ?? "All sites"}</span>
                  </span>
                  <span className="rounded-lg bg-slate-50 px-3 py-2 text-left xl:text-right">
                    <span className="block text-[11px] text-slate-500 xl:hidden">Last approved</span>
                    <span className="tabular-nums text-slate-600">{row.previous === null ? "None" : show(row.previous)}</span>
                  </span>
                  <ArrowRight className="hidden h-4 w-4 text-slate-400 xl:block" aria-hidden="true" />
                  <span className="rounded-lg bg-indigo-50 px-3 py-2 text-left xl:text-right">
                    <span className="block text-[11px] text-indigo-700 xl:hidden">This update</span>
                    <span className="text-base font-semibold tabular-nums text-slate-900">{show(row.value)}</span>{" "}
                    <span className="text-xs text-slate-500">{row.unit}</span>
                  </span>
                  <span className="col-span-2 xl:col-span-1">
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
              <ul className="divide-y divide-slate-100">
                {submission.activities.map((activity, index) => (
                  <li key={index} className="flex flex-wrap items-start justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-slate-900">{activity.title}</span>
                      {activity.note ? <span className="block text-slate-600">{activity.note}</span> : null}
                    </span>
                    <Badge variant={activity.state === "COMPLETED" ? "success" : activity.state === "BLOCKED" ? "danger" : "secondary"}>
                      {ACTIVITY_STATE_LABELS[activity.state]}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            {submission.notes ? (
              <blockquote className="whitespace-pre-line rounded-lg border-l-4 border-indigo-200 bg-slate-50 px-4 py-3 text-slate-700">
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
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              No photos with this update.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {submission.evidence.map((photo) => (
                <li key={photo.id} className="overflow-hidden rounded-lg border border-slate-200">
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

      <Card className="border-indigo-200">
        <CardHeader>
          <CardTitle>Your decision</CardTitle>
          <CardDescription>Decisions are kept permanently. A sent-back update is fixed with a correction.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">{children}</CardContent>
      </Card>
    </div>
  );
}
