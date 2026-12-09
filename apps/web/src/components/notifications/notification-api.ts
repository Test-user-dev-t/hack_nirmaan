import { apiGet, apiPost } from "@/lib/api-client";
import { notificationListSchema, type NotificationList } from "@/lib/api-types/notifications";

export const NOTIFICATIONS_CHANGED = "nirmaan:notifications-changed";

export async function listNotifications(): Promise<NotificationList> {
  return notificationListSchema.parse(await apiGet<unknown>("/api/notifications"));
}

/** The provisional read endpoints accept an empty JSON object and succeed with 204. */
export async function markNotificationsRead(id?: string): Promise<void> {
  const action = id === undefined ? "read-all" : `${encodeURIComponent(id)}/read`;
  await apiPost<void>(`/api/notifications/${action}`, {});
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}
