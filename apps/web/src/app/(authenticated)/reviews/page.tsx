import { ReviewDetailSkeleton, RouteSkeleton } from "@/components/feedback/route-skeleton";
import { LoadingRegion } from "@/components/feedback/skeleton";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, ClipboardCheck } from "lucide-react";
import {
  REVIEWER_ROLES,
  formatDate,
  hasRole,
  type ReviewQueueItem,
  type CommentsResponse,
  type ProjectListItem,
} from "@nirman/shared";
import { QueueDecision } from "@/components/reviews/queue-decision";
import { QueueList, type QueueEntry } from "@/components/reviews/queue-list";
import { ClarificationForm } from "@/components/reviews/clarification-form";
import { CommentsPanel } from "@/components/reviews/comments-panel";
import { loadComparison, loadSubmission } from "@/components/reviews/review-data";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { handleAccessError } from "@/lib/access";
import { ReviewDetail } from "@/components/reviews/review-detail";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { daysSince } from "@/lib/format";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

function toEntry(item: ReviewQueueItem, today: string, partners: string[]): QueueEntry {
  return {
    submissionId: item.submissionId,
    partners,
    projectName: item.projectName,
    projectCode: item.projectCode,
    period: `${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`,
    submittedByName: item.submittedByName,
    waitingDays: daysSince(item.submittedAt, today),
    isCorrection: item.isCorrection,
  };
}

async function SelectedReview({ item, nextHref, queueLength }: { item: ReviewQueueItem; nextHref: string; queueLength: number }) {
  const { projectId, submissionId } = item;
  const [{ submission, baseline, compared }, comments] = await Promise.all([
    loadSubmission(projectId, submissionId).then(async (submission) => ({
      submission,
      ...await loadComparison(projectId, submission),
    })),
    apiGet<CommentsResponse>(`/api/projects/${encodeURIComponent(projectId)}/comments?submissionId=${encodeURIComponent(submissionId)}`),
  ]).catch(handleAccessError);

  return (
    <>
      <ReviewDetail projectId={projectId} projectName={item.projectName} projectCode={item.projectCode} submission={submission} baseline={baseline} compared={compared}>
        {submission.reviews.length === 0 && !submission.supersededById ? (
          <div className="space-y-4">
            <QueueDecision key={submissionId} submissionId={submissionId} nextHref={nextHref} remainingAfter={queueLength - 1} />
            <details className="rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-emerald-900">Request clarification</summary>
              <div className="pt-4"><ClarificationForm projectId={projectId} submissionId={submissionId} /></div>
            </details>
          </div>
        ) : <Alert variant="info">This update has already been reviewed or corrected. Open the full update to see its history.</Alert>}
      </ReviewDetail>
      <Card className="mt-4">
        <CardHeader><CardTitle>Submission discussion</CardTitle></CardHeader>
        <CardContent><CommentsPanel projectId={projectId} data={comments} /></CardContent>
      </Card>
    </>
  );
}

/**
 * Review queue. Wide screens: the queue on the left and the open update on the right.
 * Phones: the list, then one update at a time (with a way back).
 */
type ReviewQueueProps = { searchParams: Promise<{ id?: string | string[] }> };

export default function ReviewQueuePage(props: ReviewQueueProps) {
  return (
    <Suspense fallback={<RouteSkeleton layout="reviewQueue" label="Loading the review queue" />}>
      <ReviewQueue {...props} />
    </Suspense>
  );
}

async function ReviewQueue({ searchParams }: ReviewQueueProps) {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");
  const query = await searchParams;
  const requestedId = typeof query.id === "string" ? query.id : undefined;
  const [{ queue }, { projects }] = await Promise.all([
    apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue"),
    apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
  ]).catch(handleAccessError);
  const projectPartners = new Map(projects.map((project) => [project.id, project.partners]));
  const today = new Date().toISOString().slice(0, 10);

  const header = (
    <PageHeader
      title="Progress review & verification"
      description="Only approved submissions are eligible for new donor reports."
      actions={(
        <Link href="/reviews/history" className={buttonVariants({ variant: "outline" })}>Review history</Link>
      )}
      meta={
        <Badge variant={queue.length > 0 ? "warning" : "success"}>
          {queue.length > 0 ? <ClipboardCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          {queue.length} pending verification
        </Badge>
      }
    />
  );

  if (queue.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={CheckCircle2}
          title="Nothing is waiting for review"
          description="Updates appear here when they are ready for final review."
          action={
            <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
              Back to dashboard
            </Link>
          }
        />
      </>
    );
  }

  const index = Math.max(0, queue.findIndex((item) => item.submissionId === requestedId));
  const selected = queue[index]!;
  const next = queue[index + 1] ?? queue[index - 1];
  const nextHref = next ? `/reviews?id=${encodeURIComponent(next.submissionId)}` : "/reviews";
  // On phones, show the list until an update is chosen; wide screens always show both.
  const phoneShowsDetail = requestedId !== undefined;

  return (
    <>
      {header}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.25fr)]">
        <aside aria-label="Queue" className={cn("min-w-0 lg:sticky lg:top-6", phoneShowsDetail && "hidden lg:block")}>
          <QueueList entries={queue.map((item) => toEntry(item, today, projectPartners.get(item.projectId) ?? []))} selectedId={selected.submissionId} />
        </aside>
        <section aria-label="Open update" className={cn("min-w-0", !phoneShowsDetail && "hidden lg:block")}>
          <Link href="/reviews" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 lg:hidden">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to the queue
          </Link>
          <Suspense key={selected.submissionId} fallback={<LoadingRegion label="Loading submission" navigation><ReviewDetailSkeleton /></LoadingRegion>}>
            <SelectedReview item={selected} nextHref={nextHref} queueLength={queue.length} />
          </Suspense>
        </section>
      </div>
    </>
  );
}
