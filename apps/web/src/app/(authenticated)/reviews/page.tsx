import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, ClipboardCheck } from "lucide-react";
import {
  encodeCursor,
  formatDate,
  type PageInfo,
  type ReviewQueueItem,
  type SubmissionDetail,
  type SubmissionListItem,
} from "@nirman/shared";
import { canReviewInUi } from "@/lib/ui-permissions";
import { QueueDecision } from "@/components/reviews/queue-decision";
import { QueueList, type QueueEntry } from "@/components/reviews/queue-list";
import { compareValues, pickBaseline } from "@/components/reviews/review-comparison";
import { ReviewDetail } from "@/components/reviews/review-detail";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { daysSince } from "@/lib/format";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const submissionsPath = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/submissions`;
const REVIEW_PAGE_SIZE = 25;
const MAX_REVIEW_PAGE = Math.floor(999_999_999 / REVIEW_PAGE_SIZE) + 1;

async function loadQueue(pageNumber: number) {
  const params = new URLSearchParams({ limit: String(REVIEW_PAGE_SIZE) });
  if (pageNumber > 1) params.set("cursor", encodeCursor((pageNumber - 1) * REVIEW_PAGE_SIZE));
  return apiGet<{ queue: ReviewQueueItem[]; page: PageInfo }>(`/api/reviews/queue?${params.toString()}`);
}

async function loadDetail(projectId: string, submissionId: string): Promise<SubmissionDetail> {
  return (await apiGet<{ submission: SubmissionDetail }>(`${submissionsPath(projectId)}/${encodeURIComponent(submissionId)}`)).submission;
}

function toEntry(item: ReviewQueueItem, today: string): QueueEntry {
  return {
    submissionId: item.submissionId,
    projectName: item.projectName,
    projectCode: item.projectCode,
    period: `${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`,
    submittedByName: item.submittedByName,
    waitingDays: daysSince(item.submittedAt, today),
    isCorrection: item.isCorrection,
  };
}

/** Everything the open update needs: its detail, the last approved update and the comparison. */
async function loadSelected(item: ReviewQueueItem) {
  const [submission, { submissions }] = await Promise.all([
    loadDetail(item.projectId, item.submissionId),
    apiGet<{ submissions: SubmissionListItem[] }>(submissionsPath(item.projectId)),
  ]);
  const baselineItem = pickBaseline(submission, submissions);
  const baseline = baselineItem ? await loadDetail(item.projectId, baselineItem.id) : null;
  return { submission, baseline, compared: compareValues(submission, baseline) };
}

/**
 * Review queue. Wide screens: the queue on the left and the open update on the right.
 * Phones: the list, then one update at a time (with a way back).
 */
export default async function ReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[]; page?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  if (!canReviewInUi(user)) redirect("/forbidden");
  const query = await searchParams;
  const requestedId = typeof query.id === "string" ? query.id : undefined;
  const pageParam = typeof query.page === "string" && /^\d+$/.test(query.page) ? Number(query.page) : 1;
  const requestedPage = Number.isSafeInteger(pageParam) ? Math.max(1, Math.min(pageParam, MAX_REVIEW_PAGE)) : 1;
  let queuePage = await loadQueue(requestedPage);
  const pageCount = Math.max(1, Math.ceil(queuePage.page.total / REVIEW_PAGE_SIZE));
  const pageNumber = Math.min(requestedPage, pageCount);
  if (pageNumber !== requestedPage) queuePage = await loadQueue(pageNumber);
  const { queue } = queuePage;
  const today = new Date().toISOString().slice(0, 10);

  const header = (
    <PageHeader
      eyebrow="FINAL REVIEW"
      title="Review queue"
      description="Check each update against the last approved figures, then approve it or send it back."
      meta={
      <Badge variant={queuePage.page.total > 0 ? "warning" : "success"}>
        {queuePage.page.total > 0 ? <ClipboardCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
        {queuePage.page.total} waiting
        </Badge>
      }
    />
  );

  if (queuePage.page.total === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={CheckCircle2}
          title="Nothing is waiting for review"
          description="Every progress update has a decision. New updates from the field will appear here."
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
  const { submission, baseline, compared } = await loadSelected(selected);
  // On phones, show the list until an update is chosen; wide screens always show both.
  const phoneShowsDetail = requestedId !== undefined;
  const queueHref = pageNumber > 1 ? `/reviews?page=${pageNumber}` : "/reviews";

  return (
    <>
      {header}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside aria-label="Queue" className={cn("lg:sticky lg:top-6", phoneShowsDetail && "hidden lg:block")}>
          <QueueList
            entries={queue.map((item) => toEntry(item, today))}
            selectedId={selected.submissionId}
            pageNumber={pageNumber}
            total={queuePage.page.total}
          />
        </aside>
        <section aria-label="Open update" className={cn(!phoneShowsDetail && "hidden lg:block")}>
          <Link href={queueHref} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-brand-ink lg:hidden">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to the queue
          </Link>
          <ReviewDetail
            projectId={selected.projectId}
            projectName={selected.projectName}
            projectCode={selected.projectCode}
            submission={submission}
            baseline={baseline}
            compared={compared}
          >
            <QueueDecision
              key={selected.submissionId}
              submissionId={selected.submissionId}
              nextHref="/reviews"
              remainingAfter={Math.max(0, queuePage.page.total - 1)}
            />
          </ReviewDetail>
        </section>
      </div>
    </>
  );
}
