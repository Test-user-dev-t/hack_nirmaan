"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PendingSpinner } from "@/components/feedback/pending-spinner";
import { LoadingRegion, SkeletonCards } from "@/components/feedback/skeleton";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ApiRequestError } from "@/lib/api-error";
import type { NotificationItem } from "@/lib/api-types/notifications";
import { listNotifications, markNotificationsRead } from "./notification-api";
import { NotificationList } from "./notification-list";

type AccessStatus = "forbidden" | "signed-out";
type LoadState =
  | { status: "ready"; notifications: NotificationItem[] }
  | { status: "loading" | AccessStatus | "unavailable" | "error" };

function accessStatus(error: unknown): AccessStatus | undefined {
  if (error instanceof ApiRequestError && error.status === 403) return "forbidden";
  if (error instanceof ApiRequestError && error.status === 401) return "signed-out";
}

export function NotificationCenter() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [marking, setMarking] = useState<{ id?: string } | null>(null);
  const [actionError, setActionError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    let active = true;
    listNotifications().then(
      ({ notifications }) => {
        if (active) setState({ status: "ready", notifications });
      },
      (error: unknown) => {
        if (!active) return;
        const status = error instanceof ApiRequestError && error.status === 404
          ? "unavailable"
          : accessStatus(error) ?? "error";
        setState({ status });
      },
    );
    return () => { active = false; };
  }, [attempt]);

  const notifications = state.status === "ready" ? state.notifications : [];
  const hasUnread = notifications.some((item) => item.readAt === null);

  async function markRead(id?: string, trigger?: HTMLButtonElement) {
    if (marking || !hasUnread) return;
    setMarking({ id });
    setActionError("");
    setAnnouncement("Marking notifications as read.");

    function displayRead() {
      const readAt = new Date().toISOString();
      setState({
        status: "ready",
        notifications: notifications.map((item) => (
          item.readAt === null && (id === undefined || item.id === id) ? { ...item, readAt } : item
        )),
      });
    }

    // Keep the bulk action visible while the unread indicators change.
    if (id === undefined) displayRead();
    try {
      await markNotificationsRead(id);
      if (id !== undefined) {
        // Keep keyboard focus in the row when its mark-read button disappears.
        if (trigger && document.activeElement === trigger) trigger.closest("li")?.focus();
        displayRead();
      }
      setAnnouncement(id === undefined ? "All notifications marked as read." : "Notification marked as read.");
    } catch (error) {
      const status = accessStatus(error);
      if (status) {
        setState({ status });
      } else {
        if (id === undefined) setState({ status: "ready", notifications });
        setActionError("Couldn’t mark notifications as read. Please try again.");
      }
      setAnnouncement("");
    } finally {
      setMarking(null);
    }
  }

  return (
    <Card className="max-w-xl border-[#D5D3C9] shadow-none">
      <CardHeader className="items-center gap-1 px-4 pb-3 pt-4 sm:px-5" actions={notifications.length > 0 && (
        <Button
          type="button"
          size="sm"
          variant="link"
          className="min-h-11 text-[#126967] aria-disabled:opacity-50 aria-busy:aria-disabled:opacity-100 aria-disabled:no-underline"
          aria-disabled={!hasUnread || Boolean(marking)}
          aria-busy={marking != null && marking.id === undefined ? true : undefined}
          onClick={() => void markRead()}
        >
          {marking != null && marking.id === undefined ? <PendingSpinner /> : null}
          Mark all read
        </Button>
      )}>
        <h1 className="text-base leading-6 font-semibold text-[#1A1D1B]">Notification center</h1>
      </CardHeader>
      <CardContent className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
        <p role="status" className="sr-only">{announcement}</p>
        {actionError && <Alert variant="error" role="alert">{actionError}</Alert>}
        {state.status === "loading" && (
          <LoadingRegion label="Loading notifications">
            <SkeletonCards count={2} />
          </LoadingRegion>
        )}
        {state.status === "forbidden" && (
          <Alert variant="warning" role="alert" title="You don’t have access to notifications." />
        )}
        {state.status === "signed-out" && (
          <Alert variant="warning" role="alert" title="Your session has ended.">
            <Link href="/login" className="underline underline-offset-4">Sign in again</Link>
          </Alert>
        )}
        {(state.status === "error" || state.status === "unavailable") && (
          <Alert variant="error" role="alert" title={state.status === "unavailable"
            ? "Notifications are unavailable."
            : "Couldn’t load notifications."}>
            <Button
              type="button"
              variant="link"
              className="min-h-11 text-current underline"
              onClick={() => {
                setState({ status: "loading" });
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </Button>
          </Alert>
        )}
        {state.status === "ready" && (notifications.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications yet" />
        ) : (
          <NotificationList notifications={notifications} marking={Boolean(marking)} pendingId={marking?.id} onRead={markRead} />
        ))}
      </CardContent>
    </Card>
  );
}
