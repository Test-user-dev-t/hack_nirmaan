import { afterEach, describe, expect, it, vi } from "vitest";
import type { NotificationItem } from "@/lib/api-types/notifications";
import { listNotifications, markNotificationsRead, NOTIFICATIONS_CHANGED } from "../notification-api";
import { groupNotificationsByDay, notificationHref } from "../notification-display";

const sample: NotificationItem = {
  id: "revision",
  title: "Revision v2 submitted for review",
  message: "Project Saksham’s November figures were updated.",
  createdAt: "2026-12-09T09:40:00Z",
  readAt: null,
  href: "/reviews",
};

afterEach(() => vi.unstubAllGlobals());

describe("notification display", () => {
  it("groups by the viewer’s calendar day and sorts by the actual timestamp", () => {
    const now = new Date(2026, 11, 9, 12);
    const lateToday = new Date(2026, 11, 9, 11);
    const earlyToday = new Date(2026, 11, 9, 1);
    const lateYesterday = new Date(2026, 11, 8, 23);
    const older = new Date(2026, 11, 4, 10);
    const items = [lateYesterday, earlyToday, older, lateToday].map((date, index) => ({
      ...sample,
      id: String(index),
      createdAt: date.toISOString(),
    }));

    expect(groupNotificationsByDay(items, now).map(({ label, items }) => [
      label,
      items.map(({ id }) => id),
    ])).toEqual([
      ["Today", ["3", "1"]],
      ["Yesterday", ["0"]],
      ["04 Dec 2026", ["2"]],
    ]);
    expect(items.map(({ id }) => id)).toEqual(["0", "1", "2", "3"]);
  });

  it("only links to application paths", () => {
    expect(notificationHref("/reviews?submission=revision#history")).toBe("/reviews?submission=revision#history");
    for (const href of [null, "javascript:alert(1)", "//example.org", "/\\example.org", "/\t/example.org"]) {
      expect(notificationHref(href)).toBeNull();
    }
  });
});

describe("notification API fallback", () => {
  it("uses the list endpoint and detects a malformed payload", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ notifications: [sample] }))
      .mockResolvedValueOnce(Response.json({ notifications: [{ ...sample, createdAt: "bad date" }] }));
    vi.stubGlobal("fetch", fetch);

    await expect(listNotifications()).resolves.toEqual({ notifications: [sample] });
    expect(fetch).toHaveBeenCalledWith("/api/notifications");
    await expect(listNotifications()).rejects.toThrow();
  });

  it("sends JSON read requests and refreshes the bell only on success", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json(
        { error: { code: "forbidden", message: "Forbidden" } },
        { status: 403 },
      ));
    vi.stubGlobal("fetch", fetch);
    const window = new EventTarget();
    vi.stubGlobal("window", window);
    const refresh = vi.fn();
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);

    await markNotificationsRead("revision/2");
    await markNotificationsRead();
    await expect(markNotificationsRead()).rejects.toMatchObject({ status: 403 });
    const request = { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" };
    expect(fetch).toHaveBeenNthCalledWith(1, "/api/notifications/revision%2F2/read", request);
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/notifications/read-all", request);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
