import type { NotificationItem } from "@/lib/api-types/notifications";

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export const notificationTime = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function groupNotificationsByDay(notifications: NotificationItem[], now = new Date()) {
  const today = now.toDateString();
  const previousDay = new Date(now);
  previousDay.setDate(previousDay.getDate() - 1);
  const yesterday = previousDay.toDateString();
  const days = new Map<string, { day: string; label: string; items: NotificationItem[] }>();

  const newestFirst = [...notifications].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const item of newestFirst) {
    const date = new Date(item.createdAt);
    const day = date.toDateString();
    const group = days.get(day);
    if (group) {
      group.items.push(item);
    } else {
      const label = day === today ? "Today" : day === yesterday ? "Yesterday" : dayFormat.format(date);
      days.set(day, { day, label, items: [item] });
    }
  }

  return [...days.values()];
}

export function notificationHref(href: string | null) {
  // Notification destinations are app-relative links.
  return href && /^\/(?!\/)[^\\\s]*$/u.test(href) ? href : null;
}
