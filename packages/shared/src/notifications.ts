import { z } from "zod";

/*
 * Notifications. Every person (staff, field agent, funder contact) has an inbox; push and email are
 * extra ways of delivering the same message. Messages carry no money figures, so a lock screen or
 * an email preview never shows them.
 */

export const NOTIFICATION_KINDS = [
  "field_update_received",
  "update_ready_for_review",
  "changes_requested",
  "update_verified",
  "blocker_raised",
  "blocker_resolved",
  "expense_queried",
  "report_issued",
  "grant_instalment_overdue",
  "report_due_soon",
  "report_overdue",
  "funder_question",
  "funder_reply",
  "daily_digest",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * The kinds worth an email. The rest stay in the inbox (and push), so email is not noisy: someone
 * who never opens the app still hears about what needs them, not about every small step.
 */
export const EMAIL_KINDS: readonly NotificationKind[] = [
  "changes_requested",
  "expense_queried",
  "report_issued",
  "funder_question",
  "funder_reply",
  "daily_digest",
];

/** Push services a browser can register. Anything else is refused, so the server never calls an address chosen by a user. */
const PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  return PUSH_HOST_SUFFIXES.some((suffix) => url.hostname === suffix || url.hostname.endsWith(`.${suffix}`));
}

/** A link inside the app: starts with one slash, never an outside address. */
export const appPathSchema = z
  .string()
  .max(300)
  .regex(/^\/(?!\/)[\w\-./?=&%#]*$/, "Use a path inside the app.");

export const pushSubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .max(1000)
    .refine(isAllowedPushEndpoint, "This is not a supported push service address."),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(200),
    auth: z.string().trim().min(10).max(100),
  }),
  userAgent: z.string().trim().max(300).optional(),
});

export const pushUnsubscribeSchema = z.object({ endpoint: z.string().trim().max(1000) });

export const notificationPreferenceSchema = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
});

export const notificationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** Return messages older than this time (ISO), for "load more". */
  before: z.iso.datetime({ offset: true }).optional(),
  /** Return messages newer than this time (ISO), for catching up after being offline. */
  since: z.iso.datetime({ offset: true }).optional(),
  unreadOnly: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  /** A path inside the app. */
  url: string;
  projectId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationList {
  notifications: NotificationItem[];
  unreadCount: number;
  /** Pass as `before` to load older ones; null when there are no more. */
  nextBefore: string | null;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  pushEnabled: boolean;
  /** Whether the server can send push and email at all (the inbox always works). */
  pushAvailable: boolean;
  emailAvailable: boolean;
  /** How many of this person's devices are registered for push. */
  pushDevices: number;
}
