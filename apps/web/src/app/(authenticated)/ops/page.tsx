import { redirect } from "next/navigation";
import {
  EXPENSE_CHECK_ROLES,
  hasRole,
  type CheckQueueItem,
  type ExpenseQueueItem,
  type OpsOverview,
  type PageInfo,
  type ReviewQueueItem,
} from "@nirman/shared";
import { OpsWorkspace } from "@/components/ops/ops-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { canReviewInUi, isOversightAdmin } from "@/lib/ui-permissions";

export const metadata = { title: "Action centre" };
const QUEUE_PAGE_SIZE = 25;

async function loadOpsData(canCheckExpenses: boolean, canReview: boolean) {
  try {
    return await Promise.all([
      apiGet<OpsOverview>("/api/ops/overview"),
      apiGet<{ queue: CheckQueueItem[]; page: PageInfo }>(`/api/checks/queue?limit=${QUEUE_PAGE_SIZE}`),
      canCheckExpenses
        ? apiGet<{ queue: ExpenseQueueItem[]; page: PageInfo }>(`/api/expense-checks/queue?limit=${QUEUE_PAGE_SIZE}`)
        : Promise.resolve({ queue: [] as ExpenseQueueItem[], page: { total: 0, limit: QUEUE_PAGE_SIZE, nextCursor: null } }),
      canReview
        ? apiGet<{ queue: ReviewQueueItem[]; page: { total: number } }>("/api/reviews/queue?limit=5")
        : Promise.resolve({ queue: [] as ReviewQueueItem[], page: { total: 0 } }),
    ]);
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function OpsPage() {
  const { user } = await requireServerSession();
  if (isOversightAdmin(user)) redirect("/escalations");
  const canCheckExpenses = hasRole(user, EXPENSE_CHECK_ROLES);
  const canReview = canReviewInUi(user);
  const [overview, checkData, expenseData, reviewData] = await loadOpsData(canCheckExpenses, canReview);
  return (
    <OpsWorkspace
      user={user}
      initialOverview={overview}
      initialChecks={checkData.queue}
      initialCheckPage={checkData.page}
      initialExpenses={expenseData.queue}
      initialExpensePage={expenseData.page}
      initialReviews={reviewData.queue}
      initialReviewTotal={reviewData.page.total}
    />
  );
}
