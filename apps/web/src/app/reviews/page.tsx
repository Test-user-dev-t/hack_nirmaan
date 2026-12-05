import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, ClipboardCheck, Clock, FolderKanban, RotateCcw } from "lucide-react";
import {
  REVIEWER_ROLES,
  formatDate,
  hasRole,
  type ReviewQueueItem,
  type SubmissionDetail,
} from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

const MS_PER_DAY = 86_400_000;

function summarizeLabels(labels: string[], empty: string): string {
  const unique = [...new Set(labels.filter(Boolean))];
  if (unique.length === 0) return empty;
  if (unique.length <= 2) return unique.join(", ");
  return `${unique.slice(0, 2).join(", ")} +${unique.length - 2} more`;
}

function summarizeWork(detail: SubmissionDetail): string {
  return summarizeLabels(
    [...detail.values.map((v) => v.kpiName), ...detail.activities.map((a) => a.title)],
    "Progress update"
  );
}

function summarizeSites(detail: SubmissionDetail): string {
  return summarizeLabels(
    detail.values.map((v) => v.siteName ?? "").filter(Boolean),
    "All sites"
  );
}

export default async function ReviewQueuePage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");
  const { queue } = await apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue");
  const nowMs = Date.now();

  // Fetches per-submission details for KPI/activity and site while the pending queue is small.
  const rows = await Promise.all(
    queue.map(async (item) => {
      const { submission } = await apiGet<{ submission: SubmissionDetail }>(
        `/api/projects/${encodeURIComponent(item.projectId)}/submissions/${encodeURIComponent(item.submissionId)}`
      );
      const waitingDays = Math.max(0, Math.floor((nowMs - new Date(item.submittedAt).getTime()) / MS_PER_DAY));
      return {
        item,
        work: summarizeWork(submission),
        sites: summarizeSites(submission),
        waitingDays,
      };
    })
  );

  const correctionsCount = rows.filter((r) => r.item.isCorrection).length;
  const oldestDays = rows.reduce((max, r) => Math.max(max, r.waitingDays), 0);

  return (
    <AppShell user={user} width="wide">
      <PageHeader
        title="Review queue"
        description="Submissions waiting for a decision, oldest first."
        meta={
          <Badge variant={rows.length > 0 ? "warning" : "success"}>
            {rows.length > 0 ? <ClipboardCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
            {rows.length} waiting
          </Badge>
        }
        actions={
          <Link href="/projects" className={buttonVariants({ variant: "outline" })}>
            <FolderKanban aria-hidden="true" />
            All projects
          </Link>
        }
      />

      {rows.length > 0 ? (
        <section aria-label="Review queue summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="Waiting for review" value={rows.length} icon={ClipboardCheck} tone="indigo" />
          <StatCard label="Corrections" value={correctionsCount} icon={RotateCcw} tone={correctionsCount > 0 ? "amber" : "slate"} />
          <StatCard
            label="Oldest waiting (days)"
            value={oldestDays}
            icon={Clock}
            tone={oldestDays >= 7 ? "amber" : "slate"}
          />
        </section>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Nothing is waiting for review"
          description="All submitted progress updates have received a review decision."
          action={
            <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
              Back to dashboard
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Pending submissions</CardTitle>
            <CardDescription>Open a submission to verify numbers, evidence, and record your decision.</CardDescription>
          </CardHeader>
          <Table caption="Submissions waiting for review">
            <THead>
              <tr>
                <TH>Project</TH>
                <TH className="hidden md:table-cell">KPI / activity</TH>
                <TH className="hidden lg:table-cell">Site</TH>
                <TH className="hidden sm:table-cell">Submitted by</TH>
                <TH className="hidden sm:table-cell">Submitted on</TH>
                <TH className={numeric}>Waiting days</TH>
                <TH className="text-right">Action</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map(({ item, work, sites, waitingDays }) => (
                <TR key={item.submissionId}>
                  <TD>
                    <div className="font-medium text-slate-900">{item.projectName}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{item.projectCode}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
                      </span>
                      {item.isCorrection ? (
                        <Badge variant="warning">
                          <RotateCcw aria-hidden="true" />
                          Correction
                        </Badge>
                      ) : null}
                    </div>
                  </TD>
                  <TD className="hidden md:table-cell">{work}</TD>
                  <TD className="hidden lg:table-cell text-slate-500">{sites}</TD>
                  <TD className="hidden sm:table-cell">{item.submittedByName}</TD>
                  <TD className="hidden sm:table-cell tabular-nums">{formatDate(item.submittedAt)}</TD>
                  <TD className={numeric}>
                    <Badge variant={waitingDays >= 7 ? "warning" : "secondary"}>
                      <Clock aria-hidden="true" />
                      {waitingDays} {waitingDays === 1 ? "day" : "days"}
                    </Badge>
                  </TD>
                  <TD className="text-right">
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Review
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="h-2" />
        </Card>
      )}
    </AppShell>
  );
}
