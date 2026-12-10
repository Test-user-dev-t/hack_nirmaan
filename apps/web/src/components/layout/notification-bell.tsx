"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Bell, Check, CheckCheck, Mail, Settings2 } from "lucide-react";
import type { NotificationItem, NotificationList, NotificationPreferences } from "@nirman/shared";
import { apiGet, apiPost, apiPut } from "@/lib/api-client";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@nirman/shared";

/** Live in-app notification inbox & delivery preference drawer powered by /api/notifications. */
export function NotificationBell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const refreshUnread = useCallback(() => {
    apiGet<{ unreadCount: number }>("/api/notifications/unread-count")
      .then((res) => setUnread(res.unreadCount))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshUnread();
    window.addEventListener("focus", refreshUnread);
    return () => window.removeEventListener("focus", refreshUnread);
  }, [pathname, refreshUnread]);

  const loadInbox = useCallback(async (onlyUnread: boolean, cursor?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams();
      if (onlyUnread) qs.set("unreadOnly", "true");
      if (cursor) qs.set("before", cursor);
      const data = await apiGet<NotificationList>(`/api/notifications?${qs.toString()}`);
      setUnread(data.unreadCount);
      setNextBefore(data.nextBefore);
      setItems((prev) => (cursor ? [...prev, ...data.notifications] : data.notifications));
    } catch {
      setLoadError("Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadInbox(unreadOnly);
    apiGet<NotificationPreferences>("/api/notifications/preferences")
      .then(setPrefs)
      .catch(() => {});
  }, [open, unreadOnly, loadInbox]);

  async function markOneRead(id: string): Promise<void> {
    const res = await apiPost<{ readAt: string }>(`/api/notifications/${id}/read`, {});
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, readAt: res.readAt } : item)));
    setUnread((c) => Math.max(0, c - 1));
  }

  async function markAll(): Promise<void> {
    await apiPost<{ marked: number }>("/api/notifications/read-all", {});
    const now = new Date().toISOString();
    setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? now })));
    setUnread(0);
  }

  async function updatePref(patch: Partial<Pick<NotificationPreferences, "emailEnabled" | "pushEnabled">>): Promise<void> {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      const updated = await apiPut<NotificationPreferences>("/api/notifications/preferences", {
        emailEnabled: patch.emailEnabled ?? prefs.emailEnabled,
        pushEnabled: patch.pushEnabled ?? prefs.pushEnabled,
      });
      setPrefs(updated);
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          className="relative inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Notifications</span>
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white tabular-nums">
              {unread > 99 ? "99+" : unread}
              <span className="sr-only"> unread</span>
            </span>
          ) : null}
        </button>
      </DrawerTrigger>
      <DrawerContent
        title="Notifications"
        description={unread === 0 ? "You are caught up." : `${unread} unread message${unread === 1 ? "" : "s"}.`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={!unreadOnly}
                onClick={() => setUnreadOnly(false)}
                className={`rounded-md px-2.5 py-1 font-medium ${!unreadOnly ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={unreadOnly}
                onClick={() => setUnreadOnly(true)}
                className={`rounded-md px-2.5 py-1 font-medium ${unreadOnly ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
              >
                Unread ({unread})
              </button>
            </div>
            <div className="flex items-center gap-2">
              {unread > 0 ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => void markAll()}>
                  <CheckCheck aria-hidden="true" />
                  Mark all read
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPrefs((v) => !v)}
                aria-expanded={showPrefs}
              >
                <Settings2 aria-hidden="true" />
                Settings
              </Button>
            </div>
          </div>

          {showPrefs && prefs ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-sm">
              <p className="font-medium text-slate-900">Delivery channels</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Email sends only important alerts when push did not reach you.
              </p>
              <div className="mt-3 space-y-2.5">
                <label className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-slate-700">
                    <Mail className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    Email notifications {prefs.emailAvailable ? "" : "(not set on server)"}
                  </span>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-indigo-600"
                    checked={prefs.emailEnabled}
                    disabled={savingPrefs}
                    onChange={(e) => void updatePref({ emailEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-slate-700">
                    Browser push ({prefs.pushDevices} device{prefs.pushDevices === 1 ? "" : "s"})
                  </span>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-indigo-600"
                    checked={prefs.pushEnabled}
                    disabled={savingPrefs}
                    onChange={(e) => void updatePref({ pushEnabled: e.target.checked })}
                  />
                </label>
              </div>
            </div>
          ) : null}

          {loadError ? (
            <Alert variant="error" role="alert" title={loadError}>
              <Button size="sm" variant="outline" onClick={() => void loadInbox(unreadOnly)}>Try again</Button>
            </Alert>
          ) : loading && items.length === 0 ? (
            <div className="space-y-3" role="status">
              <span className="sr-only">Loading notifications</span>
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                {unreadOnly ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Verification updates, blockers, report releases, and reminders appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    item.readAt ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={item.url}
                      onClick={() => {
                        if (!item.readAt) void markOneRead(item.id);
                        setOpen(false);
                      }}
                      className="min-w-0 flex-1 space-y-1 hover:underline"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">{item.title}</span>
                        {!item.readAt ? <Badge variant="default">New</Badge> : null}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">{item.body}</p>
                      <p className="text-xs text-slate-500">{formatDate(item.createdAt)}</p>
                    </Link>
                    {!item.readAt ? (
                      <button
                        type="button"
                        onClick={() => void markOneRead(item.id)}
                        aria-label={`Mark "${item.title}" read`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-900"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {nextBefore ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              loading={loading}
              onClick={() => void loadInbox(unreadOnly, nextBefore)}
            >
              Load older notifications
            </Button>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
