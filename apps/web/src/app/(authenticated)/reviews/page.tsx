import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Receipt, ShieldCheck } from "lucide-react";
import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  REVIEWER_ROLES,
  formatDate,
  hasRole,
  type CheckQueueItem,
  type ExpenseQueueItem,
  type ReviewQueueItem,
  type SubmissionDetail,
  type SubmissionListItem,
} from "@nirman/shared";
import { QueueDecision } from "@/components/reviews/queue-decision";
import { QueueList, type QueueEntry } from "@/components/reviews/queue-list";
import { compareValues, pickBaseline } from "@/components/reviews/review-comparison";
import { ReviewDetail } from "@/components/reviews/review-detail";
import { ExpenseChecksQueuePanel, FieldChecksQueuePanel } from "@/components/reviews/secondary-queues";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { daysSince } from "@/lib/format";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const submissionsPath = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/submissions`;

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
  searchParams: Promise<{ id?: string | string[]; view?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");
  const query = await searchParams;
  const requestedId = typeof query.id === "string" ? query.id : undefined;
  const rawView = typeof query.view === "string" ? query.view : "final";
  const view = rawView === "checks" || rawView === "expenses" ? rawView : "final";

  const canCheckField = hasRole(user, CHECKER_ROLES) || hasRole(user, ESCALATED_CHECKER_ROLES);
  const canCheckExpense = hasRole(user, EXPENSE_CHECK_ROLES);

  const [{ queue }, checksRes, expensesRes] = await Promise.all([
    apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue"),
    canCheckField ? apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue").catch(() => ({ queue: [] })) : Promise.resolve({ queue: [] }),
    canCheckExpense ? apiGet<{ queue: ExpenseQueueItem[] }>("/api/expense-checks/queue").catch(() => ({ queue: [] })) : Promise.resolve({ queue: [] }),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  const viewTabs = (
    <nav aria-label="Verification queues" className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
      <Link
        href="/reviews"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
          view === "final" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        )}
      >
        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Final reviews ({queue.length})
      </Link>
      {canCheckField ? (
        <Link
          href="/reviews?view=checks"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            view === "checks" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Field first-checks ({checksRes.queue.length})
        </Link>
      ) : null}
      {canCheckExpense ? (
        <Link
          href="/reviews?view=expenses"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            view === "expenses" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )}
        >
          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
          Expense bills ({expensesRes.queue.length})
        </Link>
      ) : null}
    </nav>
  );

  const header = (
    <PageHeader
      title="Review queue"
      description="Check each update against the last approved figures, verify escalated field submissions, or audit bills."
      meta={
        <Badge variant={queue.length > 0 ? "warning" : "success"}>
          {queue.length > 0 ? <ClipboardCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          {queue.length} waiting
        </Badge>
      }
      actions={viewTabs}
    />
  );

  if (view === "checks") {
    return (
      <>
        {header}
        <FieldChecksQueuePanel items={checksRes.queue} />
      </>
    );
  }

  if (view === "expenses") {
    return (
      <>
        {header}
        <ExpenseChecksQueuePanel items={expensesRes.queue} />
      </>
    );
  }

  if (queue.length === 0) {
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
  const next = queue[index + 1] ?? queue[index - 1];
  const nextHref = next ? `/reviews?id=${encodeURIComponent(next.submissionId)}` : "/reviews";
  const { submission, baseline, compared } = await loadSelected(selected);
  // On phones, show the list until an update is chosen; wide screens always show both.
  const phoneShowsDetail = requestedId !== undefined;

  return (
    <>
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside aria-label="Queue" className={cn("lg:sticky lg:top-6", phoneShowsDetail && "hidden lg:block")}>
          <QueueList entries={queue.map((item) => toEntry(item, today))} selectedId={selected.submissionId} />
        </aside>
        <section aria-label="Open update" className={cn(!phoneShowsDetail && "hidden lg:block")}>
          <Link href="/reviews" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 lg:hidden">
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
            <QueueDecision key={selected.submissionId} submissionId={selected.submissionId} nextHref={nextHref} remainingAfter={queue.length - 1} />
          </ReviewDetail>
        </section>
      </div>
    </>
  );
}
