"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, LoaderCircle } from "lucide-react";
import type { NotificationDto, NotificationListResponse } from "@nirman/shared";
import { NOTIFICATIONS_CHANGED } from "@/components/notifications/notification-api";

async function loadNotifications(): Promise<NotificationListResponse> {
  const response = await fetch("/api/notifications", { cache: "no-store" });
  if (!response.ok) throw new Error("Notifications are unavailable.");
  return response.json() as Promise<NotificationListResponse>;
}

function timeLabel(value: string): string {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await loadNotifications();
      setItems(result.notifications);
      setUnreadCount(result.unreadCount);
      setError(null);
    } catch {
      setError("Could not load notifications.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    const sync = () => void refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED, sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, sync);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function markRead(id: string): Promise<void> {
    const item = items.find((row) => row.id === id);
    if (!item || item.readAt) return;
    const response = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!response.ok) return;
    const now = new Date().toISOString();
    setItems((rows) => rows.map((row) => row.id === id ? { ...row, readAt: now } : row));
    setUnreadCount((count) => Math.max(0, count - 1));
  }

  async function markAllRead(): Promise<void> {
    if (!unreadCount) return;
    setLoading(true);
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error("Could not update notifications.");
      const now = new Date().toISOString();
      setItems((rows) => rows.map((row) => row.readAt ? row : { ...row, readAt: now }));
      setUnreadCount(0);
      setError(null);
    } catch {
      setError("Could not mark notifications as read.");
    } finally {
      setLoading(false);
    }
  }

  async function openNotification(item: NotificationDto): Promise<void> {
    await markRead(item.id);
    setOpen(false);
    router.push(item.href);
  }

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        onClick={() => { setOpen((value) => !value); if (!open) void refresh(); }}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount ? <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-indigo-900 px-1 text-[10px] font-semibold leading-4 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
      </button>
      {open ? (
        <section id={panelId} aria-label="Notifications" className="motion-pop-in fixed inset-x-4 top-16 z-50 lg:absolute lg:inset-x-auto lg:right-0 lg:top-11 lg:w-96 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
              <p className="text-xs text-slate-500">{unreadCount} unread</p>
            </div>
            <button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || loading} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 disabled:text-slate-400">
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </header>
          {error ? <p role="status" className="px-4 py-3 text-sm text-indigo-700">{error}</p> : null}
          <ul className="max-h-[min(70vh,28rem)] divide-y divide-slate-100 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => void openNotification(item)} className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${item.readAt ? "" : "bg-indigo-50/50"}`}>
                  <span className="flex items-start gap-2">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-indigo-600"}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900">{item.title}</span>
                      {item.projectCode ? <span className="mt-0.5 block text-[11px] font-semibold text-indigo-700">{item.projectCode}</span> : null}
                      <span className="mt-0.5 block text-xs leading-5 text-slate-600">{item.body}</span>
                      <time dateTime={item.createdAt} className="mt-1 block text-[11px] text-slate-500">{timeLabel(item.createdAt)}</time>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!loaded && !items.length ? <p role="status" className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Loading notifications</p> : null}
          {loaded && !items.length && !error ? <p className="px-4 py-8 text-center text-sm text-slate-500">You&rsquo;re all caught up.</p> : null}
          <footer className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500"><Link href="/notifications" className="font-semibold text-indigo-700 hover:underline" onClick={() => setOpen(false)}>View all notifications</Link></footer>
        </section>
      ) : null}
    </div>
  );
}
