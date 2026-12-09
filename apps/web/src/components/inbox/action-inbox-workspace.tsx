"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  ClipboardCheck,
  MailOpen,
  Receipt,
  ShieldAlert,
} from "lucide-react";
import {
  PROJECT_HEALTH_LABELS,
  formatAmount,
  formatDate,
  type CheckQueueItem,
  type ExpenseQueueItem,
  type NotificationItem,
  type ProjectHealthRow,
  type ReviewQueueItem,
} from "@nirman/shared";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type InboxFilter = "all" | "reviews" | "checks" | "expenses" | "risks" | "alerts";

export function ActionInboxWorkspace({
  reviews,
  checks,
  expenses,
  risks,
  initialNotifications,
  initialUnreadCount,
}: {
  reviews: ReviewQueueItem[];
  checks: CheckQueueItem[];
  expenses: ExpenseQueueItem[];
  risks: ProjectHealthRow[];
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openDecisionsCount = reviews.length + checks.length + expenses.length + risks.length;

  async function markRead(id: string): Promise<void> {
    setBusyId(id);
    try {
      await apiPost(`/api/notifications/${id}/read`, {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not mark alert as read.");
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead(): Promise<void> {
    setBusyId("all");
    try {
      await apiPost("/api/notifications/read-all", {});
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
      setUnreadCount(0);
      toast.success("Notification feed marked as read (open action queues remain until resolved).");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not mark all as read.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: `All (${openDecisionsCount + unreadCount})` },
              { key: "reviews", label: `Final reviews (${reviews.length})` },
              { key: "checks", label: `Field checks (${checks.length})` },
              { key: "expenses", label: `Expense bills (${expenses.length})` },
              { key: "risks", label: `Project risks (${risks.length})` },
              { key: "alerts", label: `Alerts feed (${notifications.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                filter === f.key
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {unreadCount > 0 ? (
          <Button type="button" size="sm" variant="outline" loading={busyId === "all"} onClick={() => void markAllRead()}>
            <CheckCheck aria-hidden="true" /> Mark alerts read ({unreadCount})
          </Button>
        ) : null}
      </div>

      {filter !== "alerts" ? (
        <section aria-label="Open responsibilities" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Unresolved responsibilities ({openDecisionsCount})
            </h2>
            <p className="text-xs text-slate-500">Reading an alert does not close an open operational item.</p>
          </div>

          {openDecisionsCount === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="You are caught up on decisions"
              description="No reviews, escalated field checks, queried bills, or overdue/at-risk project alerts need action right now."
            />
          ) : (
            <div className="space-y-3">
              {(filter === "all" || filter === "risks") &&
                risks.map((p) => (
                  <Card key={`risk-${p.id}`}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`/projects/${p.id}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                              {p.code} · {p.name}
                            </Link>
                            <Badge variant={p.status === "overdue" ? "danger" : "warning"}>
                              {PROJECT_HEALTH_LABELS[p.status]}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{p.reasons[0] ?? "Delivery attention needed."}</p>
                        </div>
                      </div>
                      <Link href={`/projects/${p.id}`} className="text-xs font-semibold text-indigo-700 hover:underline">
                        Open workspace →
                      </Link>
                    </CardContent>
                  </Card>
                ))}

              {(filter === "all" || filter === "reviews") &&
                reviews.map((r) => (
                  <Card key={`rev-${r.submissionId}`}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`/reviews?id=${r.submissionId}`} className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                              Final review: {r.projectCode} · {r.projectName}
                            </Link>
                            {r.isCorrection ? <Badge variant="info">Correction</Badge> : <Badge variant="warning">Awaiting approval</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {formatDate(r.periodStart)} to {formatDate(r.periodEnd)} · submitted by {r.submittedByName}
                          </p>
                        </div>
                      </div>
                      <Link href={`/reviews?id=${r.submissionId}`} className="text-xs font-semibold text-indigo-700 hover:underline">
                        Review figures →
                      </Link>
                    </CardContent>
                  </Card>
                ))}

              {(filter === "all" || filter === "checks") &&
                checks.map((c) => (
                  <Card key={`chk-${c.submissionId}`}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href="/reviews?view=checks" className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                              Field first-check: {c.projectCode} · {c.projectName}
                            </Link>
                            <Badge variant={c.escalated ? "danger" : "warning"}>
                              {c.escalated ? `Escalated (${c.waitingDays}d)` : `${c.waitingDays}d waiting`}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {c.siteName ?? "Project-wide"} · submitted by {c.submittedByName}
                          </p>
                        </div>
                      </div>
                      <Link href="/reviews?view=checks" className="text-xs font-semibold text-indigo-700 hover:underline">
                        Check submission →
                      </Link>
                    </CardContent>
                  </Card>
                ))}

              {(filter === "all" || filter === "expenses") &&
                expenses.map((e) => (
                  <Card key={`exp-${e.expenseId}`}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                          <Receipt className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href="/reviews?view=expenses" className="text-sm font-semibold text-slate-900 hover:text-indigo-700">
                              Verify bill: {e.currency} {formatAmount(e.amount)} · {e.category}
                            </Link>
                            <Badge variant={e.hasBill ? "success" : "warning"}>
                              {e.hasBill ? "Bill uploaded" : "Missing bill"}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {e.projectCode} · {e.description}
                          </p>
                        </div>
                      </div>
                      <Link href="/reviews?view=expenses" className="text-xs font-semibold text-indigo-700 hover:underline">
                        Check bill →
                      </Link>
                    </CardContent>
                  </Card>
                ))}
            </div>
          )}
        </section>
      ) : null}

      {filter === "all" || filter === "alerts" ? (
        <Card>
          <CardHeader>
            <CardTitle>Chronological notifications ({notifications.length})</CardTitle>
            <CardDescription>System events delivered to your account. Unread alerts remain highlighted until acknowledged.</CardDescription>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
              <EmptyState icon={Bell} title="No notifications yet" description="Events across your assigned projects appear here." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        {!n.readAt ? <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" aria-label="Unread" /> : null}
                        <Link href={n.url || "/dashboard"} className={cn("font-medium hover:text-indigo-700", n.readAt ? "text-slate-700" : "text-slate-900")}>
                          {n.title}
                        </Link>
                        {!n.readAt ? <Badge variant="info">Unread</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-600">{n.body}</p>
                      <p className="text-xs text-slate-400 tabular-nums">{formatDate(n.createdAt)}</p>
                    </div>
                    {!n.readAt ? (
                      <Button type="button" size="sm" variant="ghost" loading={busyId === n.id} onClick={() => void markRead(n.id)}>
                        <MailOpen aria-hidden="true" /> Mark read
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
