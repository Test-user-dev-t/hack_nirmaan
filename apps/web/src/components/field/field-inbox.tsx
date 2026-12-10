"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDate, type NotificationList } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function FieldInbox() {
  const [inbox, setInbox] = useState<NotificationList | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load(before?: string) {
    setError(false);
    setLoading(true);
    try {
      const page = await apiGet<NotificationList>(`/api/notifications${before ? `?before=${encodeURIComponent(before)}` : ""}`);
      setInbox((previous) => before && previous
        ? { ...page, notifications: [...previous.notifications, ...page.notifications] } : page);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiGet<NotificationList>("/api/notifications").then((page) => {
      if (active) setInbox(page);
    }, () => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function markRead(id: string) {
    setError(false);
    try {
      const { readAt } = await apiPost<{ readAt: string }>(`/api/notifications/${id}/read`);
      setInbox((previous) => previous ? {
        ...previous, notifications: previous.notifications.map((item) => item.id === id ? { ...item, readAt } : item),
      } : previous);
    } catch {
      setError(true);
    }
  }

  return (
    <section aria-label="Field inbox" className="space-y-3">
      {error ? <Alert variant="error" role="alert" title="Could not refresh your inbox">
        <Button type="button" variant="outline" className="mt-2 min-h-11" onClick={() => void load()}>Try again</Button>
      </Alert> : null}
      {!inbox && loading ? <p role="status" className="text-sm">Loading messages…</p> : null}
      {inbox && !inbox.notifications.length ? <EmptyState icon={Bell} title="No messages yet" /> : null}
      {inbox?.notifications.length ? (
        <ul className="space-y-3">
          {inbox.notifications.map((item) => (
            <li key={item.id}>
              <Card className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{item.title}</p>
                  {!item.readAt ? <Badge variant="info">Unread</Badge> : null}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{item.body}</p>
                <p className="text-sm text-slate-600">{formatDate(item.createdAt)}</p>
                {!item.readAt ? <Button type="button" variant="outline" className="min-h-11"
                  onClick={() => void markRead(item.id)}>Mark as read<span className="sr-only">: {item.title}</span></Button> : null}
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
      {inbox?.nextBefore ? <Button type="button" variant="outline" loading={loading} className="min-h-11"
        onClick={() => void load(inbox.nextBefore ?? undefined)}>Load older messages</Button> : null}
    </section>
  );
}
