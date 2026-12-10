"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell, CheckCheck, MailOpen } from "lucide-react";
import { formatDate, type NotificationList } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { apiGet, apiPost } from "@/lib/api-client";
import { toast } from "@/components/ui/toast";

export function InboxNotifications({ initial }: { initial: NotificationList }) {
  const [feed, setFeed] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function markRead(id?: string) {
    setError("");
    setBusy(id ?? "all");
    try {
      const path = id ? `/api/notifications/${id}/read` : "/api/notifications/read-all";
      const { readAt } = await apiPost<{ readAt?: string }>(path, {});
      const now = readAt ?? new Date().toISOString();
      setFeed((previous) => ({
        ...previous,
        unreadCount: id ? Math.max(previous.unreadCount - 1, 0) : 0,
        notifications: previous.notifications.map((item) => !id || item.id === id ? { ...item, readAt: item.readAt ?? now } : item),
      }));
      toast.success(id ? "Alert marked as read." : "All alerts marked as read.");
    } catch {
      setError("Could not mark alerts as read. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function loadMore() {
    if (!feed.nextBefore) return;
    setError("");
    setBusy("more");
    try {
      const params = new URLSearchParams({ limit: "20", before: feed.nextBefore });
      const last = feed.notifications.at(-1);
      if (last) params.set("beforeId", last.id);
      const page = await apiGet<NotificationList>(`/api/notifications?${params}`);
      setFeed((previous) => ({ ...page, notifications: [...previous.notifications, ...page.notifications] }));
    } catch {
      setError("Could not load older alerts. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader actions={feed.unreadCount ? (
        <Button size="sm" variant="outline" loading={busy === "all"} disabled={busy !== null} onClick={() => void markRead()}>
          <CheckCheck aria-hidden="true" /> Mark all alerts read
        </Button>
      ) : undefined}>
        <CardTitle>Chronological notifications</CardTitle>
        <CardDescription><span role="status">{feed.unreadCount} unread</span></CardDescription>
      </CardHeader>
      <CardContent>
        {error ? <Alert variant="error" role="alert" title={error} /> : null}
        {feed.notifications.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications yet" description="Updates from your projects will appear here." />
        ) : (
          <ul className="divide-y divide-slate-200">
            {feed.notifications.map((item) => (
              <li className="flex flex-wrap items-start justify-between gap-2 py-3" key={item.id}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.url ? <Link href={item.url} className="break-words font-semibold text-indigo-700 hover:underline">{item.title}</Link> : <span className="font-semibold">{item.title}</span>}
                    {!item.readAt ? <Badge variant="info">Unread</Badge> : null}
                  </div>
                  <p className="break-words text-sm text-slate-700">{item.body}</p>
                  <time className="block text-xs text-slate-600" dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                </div>
                {!item.readAt ? (
                  <Button size="sm" variant="ghost" aria-label={`Mark read: ${item.title}`} loading={busy === item.id} disabled={busy !== null} onClick={() => void markRead(item.id)}>
                    <MailOpen aria-hidden="true" /> Mark read
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {feed.nextBefore ? (
          <Button size="sm" variant="outline" loading={busy === "more"} disabled={busy !== null} onClick={() => void loadMore()}>Load older alerts</Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
