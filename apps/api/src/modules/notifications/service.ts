import type { Prisma } from "@prisma/client";
import {
  appPathSchema,
  notificationListQuerySchema,
  notificationPreferenceSchema,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
  type NotificationItem,
  type NotificationKind,
  type NotificationList,
  type NotificationPreferences,
} from "@nirman/shared";
import type { AuditRequestMeta } from "@/lib/audit";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { emailConfig, pushConfig } from "./config";

type Db = Pick<Prisma.TransactionClient, "notification" | "user" | "auditLog">;

export interface NotifyInput {
  userIds: readonly string[];
  kind: NotificationKind | "interaction_ack_required" | "escalation_raised" | "escalation_commented" | "escalation_resolved";
  title: string;
  body: string;
  /** A path inside the app. */
  url: string;
  projectId?: string | null;
  /** Names the event, so telling the same person about it twice does nothing. */
  dedupeKey: string;
  audit?: AuditRequestMeta & { actorId: string };
}

/** Put a message in each person's inbox. Disabled accounts are skipped; repeats are ignored. */
export async function notify(db: Db, input: NotifyInput): Promise<number> {
  const url = appPathSchema.parse(input.url);
  const ids = [...new Set(input.userIds)];
  if (ids.length === 0) return 0;
  const active = await db.user.findMany({ where: { id: { in: ids }, disabledAt: null }, select: { id: true } });
  if (active.length === 0) return 0;
  const data = active.map((user) => ({
    userId: user.id,
    kind: input.kind,
    title: input.title.slice(0, 120),
    body: input.body.slice(0, 500),
    url,
    projectId: input.projectId ?? null,
    dedupeKey: input.dedupeKey,
  }));
  if (!input.audit) return (await db.notification.createMany({ data, skipDuplicates: true })).count;

  const audit = input.audit;
  const rows = await db.notification.createManyAndReturn({
    data, skipDuplicates: true, select: { id: true, userId: true },
  });
  if (rows.length > 0) {
    await db.auditLog.createMany({
      data: rows.map(({ id, userId }) => ({
        ...audit, entityType: "notification", entityId: id, action: "create",
        afterJson: { userId, kind: input.kind, projectId: input.projectId ?? null, dedupeKey: input.dedupeKey },
      })),
    });
  }
  return rows.length;
}

/**
 * Tell people about something that already happened, without ever failing the action itself: a
 * broken inbox must not undo an approval.
 */
export async function notifySafely(input: NotifyInput | Promise<NotifyInput | null>): Promise<void> {
  try {
    const resolved = await input;
    if (resolved?.audit) await prisma.$transaction((tx) => notify(tx, resolved));
    else if (resolved) await notify(prisma, resolved);
  } catch (error) {
    console.error("Could not create notification:", error);
  }
}

const toItem = (row: Prisma.NotificationGetPayload<object>): NotificationItem => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  body: row.body,
  url: row.url,
  projectId: row.projectId,
  createdAt: row.createdAt.toISOString(),
  readAt: row.readAt?.toISOString() ?? null,
});

/** The caller's own inbox, newest first. */
export async function listNotifications(user: AuthenticatedUser, query: unknown): Promise<NotificationList> {
  const q = notificationListQuerySchema.parse(query);
  const rows = await prisma.notification.findMany({
    where: {
      userId: user.id,
      ...(q.unreadOnly ? { readAt: null } : {}),
      ...(q.before || q.since
        ? { createdAt: { ...(q.before ? { lt: new Date(q.before) } : {}), ...(q.since ? { gt: new Date(q.since) } : {}) } }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: q.limit + 1,
  });
  const page = rows.slice(0, q.limit);
  return {
    notifications: page.map(toItem),
    unreadCount: await prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    nextBefore: rows.length > q.limit ? (page[page.length - 1]?.createdAt.toISOString() ?? null) : null,
  };
}

export async function unreadCount(user: AuthenticatedUser): Promise<{ unreadCount: number }> {
  return { unreadCount: await prisma.notification.count({ where: { userId: user.id, readAt: null } }) };
}

/** Mark one of the caller's own messages as read. Someone else's reads as missing. */
export async function markRead(user: AuthenticatedUser, id: string): Promise<{ readAt: string }> {
  const readAt = new Date();
  const result = await prisma.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt } });
  if (result.count === 0 && !(await prisma.notification.count({ where: { id, userId: user.id } }))) {
    throw new ApiError(404, "not_found", "Notification not found.");
  }
  return { readAt: readAt.toISOString() };
}

export async function markAllRead(user: AuthenticatedUser): Promise<{ marked: number }> {
  const result = await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  return { marked: result.count };
}

export async function getPreferences(user: AuthenticatedUser): Promise<NotificationPreferences> {
  const [pref, devices] = await Promise.all([
    prisma.notificationPreference.findUnique({ where: { userId: user.id } }),
    prisma.pushSubscription.count({ where: { userId: user.id, revokedAt: null } }),
  ]);
  return {
    emailEnabled: pref?.emailEnabled ?? true,
    pushEnabled: pref?.pushEnabled ?? true,
    pushAvailable: pushConfig() !== null,
    emailAvailable: emailConfig() !== null,
    pushDevices: devices,
  };
}

export async function setPreferences(user: AuthenticatedUser, input: unknown): Promise<NotificationPreferences> {
  const data = notificationPreferenceSchema.parse(input);
  await prisma.notificationPreference.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  return getPreferences(user);
}

/** The public key a browser needs to register for push; null when push is not set up. */
export function getPushPublicKey(): { publicKey: string | null } {
  return { publicKey: pushConfig()?.publicKey ?? null };
}

const MAX_DEVICES_PER_PERSON = 10;

/** Register this device for push. The same device registering again just re-attaches it to the caller. */
export async function subscribePush(user: AuthenticatedUser, input: unknown): Promise<{ registered: true }> {
  const data = pushSubscribeSchema.parse(input);
  const mine = await prisma.pushSubscription.count({ where: { userId: user.id, revokedAt: null } });
  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint: data.endpoint }, select: { userId: true } });
  if (!existing && mine >= MAX_DEVICES_PER_PERSON) {
    throw new ApiError(400, "validation_failed", "You have registered the most devices allowed. Remove one first.");
  }
  await prisma.pushSubscription.upsert({
    where: { endpoint: data.endpoint },
    create: { userId: user.id, endpoint: data.endpoint, p256dh: data.keys.p256dh, auth: data.keys.auth, userAgent: data.userAgent ?? null },
    // A device used by someone else after sign-out now belongs to whoever registers it.
    update: { userId: user.id, p256dh: data.keys.p256dh, auth: data.keys.auth, userAgent: data.userAgent ?? null, revokedAt: null },
  });
  return { registered: true };
}

export async function unsubscribePush(user: AuthenticatedUser, input: unknown): Promise<{ removed: number }> {
  const data = pushUnsubscribeSchema.parse(input);
  const result = await prisma.pushSubscription.updateMany({
    where: { endpoint: data.endpoint, userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { removed: result.count };
}
