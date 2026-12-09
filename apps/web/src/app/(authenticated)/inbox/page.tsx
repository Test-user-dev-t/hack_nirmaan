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
import { ActionInboxWorkspace } from "@/components/inbox/action-inbox-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function InboxPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const isReviewer = hasRole(user, REVIEWER_ROLES);
  const canCheckField = hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]);
  const canCheckExpense = hasRole(user, EXPENSE_CHECK_ROLES);

  const [summary, notifRes, reviewsRes, checksRes, expensesRes] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    apiGet<NotificationList>("/api/notifications?limit=50").catch(() => ({
      notifications: [],
      unreadCount: 0,
      nextBefore: null,
    })),
    isReviewer ? apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue?limit=50").catch(() => ({ queue: [] })) : Promise.resolve({ queue: [] }),
    canCheckField ? apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue?limit=50").catch(() => ({ queue: [] })) : Promise.resolve({ queue: [] }),
    canCheckExpense ? apiGet<{ queue: ExpenseQueueItem[] }>("/api/expense-checks/queue?limit=50").catch(() => ({ queue: [] })) : Promise.resolve({ queue: [] }),
  ]);

  return (
    <>
      <PageHeader
        title="Action Inbox"
        description="Unified triage for decisions, escalated checks, bill verification, project risks, and unread alerts."
      />
      <ActionInboxWorkspace
        reviews={reviewsRes.queue}
        checks={checksRes.queue}
        expenses={expensesRes.queue}
        risks={summary.needsAttention}
        initialNotifications={notifRes.notifications}
        initialUnreadCount={notifRes.unreadCount}
      />
    </>
  );
}
