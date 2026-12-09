"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, CheckCheck, RefreshCw, X } from "lucide-react";
import type { NotificationItem, NotificationList } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";

const POLL_MS = 60_000;

interface NotificationsState {
  unread: number;
  open: () => void;
  refresh: () => void;
}

const NotificationsContext = createContext<NotificationsState>({ unread: 0, open: () => {}, refresh: () => {} });

export function useNotifications(): NotificationsState {
  return useContext(NotificationsContext);
}

/**
 * Keeps the unread count fresh (every minute, when the tab regains focus, and after any change),
 * shows it in the tab title as "(3) Dashboard", and owns the side panel.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);

  const refresh = useCallback(() => {
    apiGet<{ unreadCount: number }>("/api/notifications/unread-count")
      .then((data) => setUnread(data.unreadCount ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  useTitleCount(unread);

  const value = useMemo(() => ({ unread, open: () => setPanelOpen(true), refresh }), [unread, refresh]);
  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <NotificationsPanel open={panelOpen} onClose={() => setPanelOpen(false)} onChange={refresh} />
    </NotificationsContext.Provider>
  );
}

/** Prefixes the tab title with the unread count, and keeps it there when pages change the title. */
function useTitleCount(count: number): void {
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\+?\)\s/, "");
      const next = count > 0 ? `(${count > 99 ? "99+" : count}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    const title = document.querySelector("title");
    if (!title) return;
    const observer = new MutationObserver(apply);
    observer.observe(title, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [count]);
}

/** The bell. The count is part of the button's name, so screen readers hear it too. */
export function NotificationBell({ className }: { className?: string }) {
  const { unread, open } = useNotifications();
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <button
      type="button"
      onClick={open}
      aria-label={label}
      title={label}
      className={cn("relative flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink", className)}
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread > 0 ? (
        <span className="motion-pop figures absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bad px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-canvas">
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </button>
  );
}

function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

type Load = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: NotificationItem[] };

/** A side panel (a native modal dialog: focus stays inside, Esc closes, focus returns to the bell). */
function NotificationsPanel({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  const fetchList = useCallback(() => {
    setLoad({ kind: "loading" });
    apiGet<NotificationList>("/api/notifications?limit=30")
      .then((data) => setLoad({ kind: "ready", items: data.notifications }))
      .catch(() => setLoad({ kind: "error" }));
  }, []);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      fetchList();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open, fetchList]);

  async function openItem(item: NotificationItem): Promise<void> {
    if (!item.readAt) {
      await apiPost(`/api/notifications/${item.id}/read`, {}).catch(() => {});
      onChange();
    }
    onClose();
    router.push(item.url);
  }

  async function markAll(): Promise<void> {
    setBusy(true);
    try {
      await apiPost("/api/notifications/read-all", {});
      setLoad((current) =>
        current.kind === "ready" ? { kind: "ready", items: current.items.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })) } : current
      );
      onChange();
      toast.success("All notifications marked as read");
    } catch {
      toast.error("Couldn't mark them as read", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const items = load.kind === "ready" ? load.items : [];
  const fresh = items.filter((i) => !i.readAt);
  const earlier = items.filter((i) => i.readAt);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      aria-labelledby="notifications-title"
      className="fixed inset-y-0 right-0 m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-transparent p-0 text-ink backdrop:bg-overlay backdrop:backdrop-blur-[2px]"
    >
      <div className="motion-slide-in-right flex h-full flex-col border-l border-line bg-surface shadow-lg">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div>
            <h2 id="notifications-title" className="text-base font-semibold">Notifications</h2>
            <p className="text-sm text-ink-3">{fresh.length > 0 ? `${fresh.length} new` : "Nothing new"}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={markAll}
              disabled={busy || fresh.length === 0}
              className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-brand-ink hover:bg-brand-soft disabled:pointer-events-none disabled:opacity-40"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read
            </button>
            <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="Close notifications">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {load.kind === "loading" ? (
            <ul className="space-y-2 px-2" aria-busy="true" aria-label="Loading notifications">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="space-y-2 rounded-lg p-3">
                  <div className="skeleton h-4 w-2/3" />
                  <div className="skeleton h-3 w-full" />
                </li>
              ))}
            </ul>
          ) : load.kind === "error" ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" role="alert">
              <p className="text-sm font-medium">Notifications didn&apos;t load</p>
              <p className="text-sm text-ink-3">Check your connection, then try again.</p>
              <button type="button" onClick={fetchList} className="mt-1 inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-sm font-medium hover:bg-surface-2">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
              </button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={BellOff} kind="done" title="You're all caught up" description="Reviews, reminders and replies will appear here." className="m-2" />
          ) : (
            <div className="space-y-4">
              {fresh.length > 0 ? <NotificationGroup title="New" items={fresh} onOpen={openItem} /> : null}
              {earlier.length > 0 ? <NotificationGroup title="Earlier" items={earlier} onOpen={openItem} /> : null}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

function NotificationGroup({ title, items, onOpen }: { title: string; items: NotificationItem[]; onOpen: (item: NotificationItem) => void }) {
  return (
    <section aria-label={title}>
      <h3 className="px-3 pb-1 text-xs font-medium uppercase tracking-[0.12em] text-ink-3">{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="group flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-surface-2"
            >
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.readAt ? "bg-transparent" : "bg-brand")} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", item.readAt ? "text-ink-2" : "font-semibold text-ink")}>
                  {!item.readAt ? <span className="sr-only">Unread: </span> : null}
                  {item.title}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-sm text-ink-3">{item.body}</span>
                <span className="mt-1 block text-xs text-ink-3">{timeAgo(item.createdAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
