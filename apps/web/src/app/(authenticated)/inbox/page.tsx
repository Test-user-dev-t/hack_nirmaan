import { redirect } from "next/navigation";
import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  REVIEWER_ROLES,
  hasRole,
  homePathFor,
  isStaffRole,
  type CheckQueueItem,
  type DashboardSummary,
  type ExpenseQueueItem,
  type NotificationList,
  type ReviewQueueItem,
} from "@nirman/shared";
import { ActionInboxWorkspace, type InboxQueue } from "@/components/inbox/action-inbox-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function InboxPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const [summary, notifications, reviews, checks, expenses] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    apiGet<NotificationList>("/api/notifications?limit=20"),
    hasRole(user, REVIEWER_ROLES) ? apiGet<InboxQueue<ReviewQueueItem>>("/api/reviews/queue?limit=10") : null,
    hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]) ? apiGet<InboxQueue<CheckQueueItem>>("/api/checks/queue?limit=10") : null,
    hasRole(user, EXPENSE_CHECK_ROLES) ? apiGet<InboxQueue<ExpenseQueueItem>>("/api/notifications/expense-queue?limit=10") : null,
  ]).catch(handleAccessError);

  return (
    <>
      <PageHeader title="Action Inbox" description="See what needs your attention and take the next step across your projects." />
      <ActionInboxWorkspace reviews={reviews} checks={checks} expenses={expenses} risks={summary.needsAttention} notifications={notifications} />
    </>
  );
}
