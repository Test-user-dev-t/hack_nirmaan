import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Receipt, ShieldCheck } from "lucide-react";
import {
  CHECKER_ROLES, ESCALATED_CHECKER_ROLES, EXPENSE_CHECK_ROLES, REVIEWER_ROLES,
  formatDate, hasRole, decodeCursor, encodeCursor, idSchema,
  type CheckQueueItem, type ExpenseQueueItem, type PageInfo, type ReviewQueueItem, type SubmissionDetail,
} from "@nirman/shared";
import { QueueDecision } from "@/components/reviews/queue-decision";
import { QueueFilters, type QueueProject } from "@/components/reviews/queue-filters";
import { QueueList } from "@/components/reviews/queue-list";
import { QueueShortcuts } from "@/components/reviews/queue-shortcuts";
import { ReviewDetail, type ComparedValue } from "@/components/reviews/review-detail";
import { ExpenseChecksQueuePanel, FieldChecksQueuePanel } from "@/components/reviews/secondary-queues";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { ApiRequestError } from "@/lib/api-error";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

type Query = Record<string, string | string[] | undefined>;
const value = (query: Query, key: string) => typeof query[key] === "string" ? query[key] : undefined;
type ReviewItem = ReviewQueueItem & { waitingDays: number };

function queueFilters(query: Query) {
  const params = new URLSearchParams();
  for (const key of ["project", "programme"]) {
    const parsed = idSchema.safeParse(value(query, key));
    if (parsed.success) params.set(key, parsed.data);
  }
  const search = value(query, "q")?.trim().slice(0, 100);
  if (search) params.set("q", search);
  const age = value(query, "age");
  if (age === "recent" || age === "week" || age === "fortnight") params.set("age", age);
  return params;
}

function queueHref(filters: URLSearchParams, cursor?: string | null, id?: string) {
  const params = new URLSearchParams(filters);
  if (cursor) params.set("cursor", cursor);
  if (id) params.set("id", id);
  return params.size ? `/reviews?${params}` : "/reviews";
}

async function SelectedReview({ item, nextHref, remainingAfter }: {
  item: ReviewQueueItem; nextHref: string; remainingAfter: number;
}) {
  const id = encodeURIComponent(item.submissionId);
  const result = await Promise.all([
    apiGet<{ submission: SubmissionDetail }>(`/api/projects/${encodeURIComponent(item.projectId)}/submissions/${id}`),
    apiGet<{ compared: ComparedValue[] }>(`/api/reviews/${id}/comparison`),
  ]).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    return null;
  });
  if (!result) return <Alert variant="error" role="alert" title="Could not open this update">
    Choose another update or <Link className="underline" href={nextHref}>return to the queue</Link>.
  </Alert>;

  const [{ submission }, { compared }] = result;
  return (
    <ReviewDetail projectId={item.projectId} projectName={item.projectName} projectCode={item.projectCode}
      submission={submission} compared={compared}>
      <QueueDecision key={id} submissionId={item.submissionId} nextHref={nextHref} remainingAfter={remainingAfter} />
    </ReviewDetail>
  );
}

export default async function ReviewQueuePage({ searchParams }: { searchParams: Promise<Query> }) {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");

  const query = await searchParams;
  const id = value(query, "id");
  const rawView = value(query, "view");
  const view = rawView === "checks" || rawView === "expenses" ? rawView : "final";
  const canCheckField = hasRole(user, CHECKER_ROLES) || hasRole(user, ESCALATED_CHECKER_ROLES);
  const canCheckExpense = hasRole(user, EXPENSE_CHECK_ROLES);
  if ((view === "checks" && !canCheckField) || (view === "expenses" && !canCheckExpense)) redirect("/forbidden");

  const sections = [
    { id: "final", label: "Final reviews", href: "/reviews", icon: ClipboardCheck },
    ...(canCheckField ? [{ id: "checks", label: "Field first-checks", href: "/reviews?view=checks", icon: ShieldCheck }] : []),
    ...(canCheckExpense ? [{ id: "expenses", label: "Expense bills", href: "/reviews?view=expenses", icon: Receipt }] : []),
  ];

  const header = (
    <PageHeader title="Review queue" description="Check updates and decide which figures can go into donor reports."
      actions={
        <nav aria-label="Verification queues" className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {sections.map(({ id, label, href, icon: Icon }) => (
            <Link key={id} href={href} aria-current={id === view ? "page" : undefined}
              className={buttonVariants({ variant: id === view ? "default" : "ghost", size: "sm" })}>
              <Icon aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
      }
    />
  );

  if (view === "checks") {
    const { queue } = await apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue");
    return <>{header}<FieldChecksQueuePanel items={queue} /></>;
  }
  if (view === "expenses") {
    const { queue } = await apiGet<{ queue: ExpenseQueueItem[] }>("/api/expense-checks/queue");
    return <>{header}<ExpenseChecksQueuePanel items={queue} /></>;
  }

  const filters = queueFilters(query);
  const rawCursor = value(query, "cursor");
  const offset = decodeCursor(rawCursor) ?? 0;
  const cursor = offset > 0 ? rawCursor : undefined;
  const request = new URLSearchParams(filters);
  if (cursor) request.set("cursor", cursor);
  const { queue, page, projects } = await apiGet<{ queue: ReviewItem[]; page: PageInfo; projects: QueueProject[] }>(`/api/reviews/queue?${request}`);
  const index = Math.max(0, queue.findIndex((item) => item.submissionId === id));
  const selected = queue[index];
  const first = queueHref(filters);
  const listHref = queueHref(filters, cursor);
  const nextPage = page.nextCursor ? queueHref(filters, page.nextCursor) : undefined;
  const prevPage = offset > 0 ? queueHref(filters, offset > page.limit ? encodeCursor(offset - page.limit) : undefined) : undefined;
  const next = queue[index + 1] ? queueHref(filters, cursor, queue[index + 1]!.submissionId) : nextPage;
  const previous = queue[index - 1] ? queueHref(filters, cursor, queue[index - 1]!.submissionId) : prevPage;
  const afterDecision = queue[index + 1] ?? queue[index - 1];
  const nextAfterDecision = afterDecision ? queueHref(filters, cursor, afterDecision.submissionId) : first;

  return (
    <>
      {header}
      <div className={cn(id && selected && "hidden lg:block")}><QueueFilters projects={projects} filters={filters} /></div>
      {!selected ? (
        <EmptyState icon={CheckCircle2} title={filters.size ? "No updates match these filters" : "Nothing is waiting for review"}
          description={offset ? "Return to the start of the queue." : "Updates that need a decision appear here."}
          action={filters.size || offset ? <Link className={buttonVariants({ variant: "outline" })} href="/reviews">Show all updates</Link> : undefined} />
      ) : (
        <QueueShortcuts selectedId={selected.submissionId} next={next} previous={previous}>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,2fr)]">
            <aside aria-label="Queue" className={cn("min-w-0 space-y-3", id && "hidden lg:block")}>
              <p className="text-sm font-medium text-slate-700">{page.total} waiting · oldest first</p>
              <QueueList selectedId={selected.submissionId} entries={queue.map((item) => ({
                ...item,
                href: queueHref(filters, cursor, item.submissionId),
                period: `${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`,
              }))} />
              {prevPage || nextPage ? <nav aria-label="Queue pages" className="flex flex-wrap gap-2">
                {prevPage ? <Link href={prevPage} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous page</Link> : null}
                {nextPage ? <Link href={nextPage} className={buttonVariants({ variant: "outline", size: "sm" })}>Next page</Link> : null}
              </nav> : null}
            </aside>
            <section aria-label="Open update" className={cn("min-w-0", !id && "hidden lg:block")}>
              <Link href={listHref} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 lg:hidden">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the queue
              </Link>
              <Suspense key={selected.submissionId} fallback={<div role="status" className="space-y-3">
                <p className="text-sm text-slate-600">Loading the update…</p><Skeleton className="h-40" />
              </div>}>
                <SelectedReview item={selected} nextHref={nextAfterDecision} remainingAfter={page.total - 1} />
              </Suspense>
            </section>
          </div>
        </QueueShortcuts>
      )}
    </>
  );
}
