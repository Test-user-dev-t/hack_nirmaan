import type { NotificationKind, Prisma } from "@prisma/client";
import { ROLES, type AuthenticatedUser } from "@nirman/shared";
import { assertHasRole, assertProjectAccess } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { ApiError } from "@/http/errors";

export interface NotificationInput {
  userId: string;
  projectId?: string | null;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  dedupeKey?: string;
}

export async function notifyUsers(
  tx: Prisma.TransactionClient,
  recipients: readonly string[],
  notification: Omit<NotificationInput, "userId">
): Promise<void> {
  const userIds = [...new Set(recipients)];
  if (userIds.length === 0) return;
  await tx.notification.createMany({
    data: userIds.map((userId) => ({ ...notification, userId })),
    skipDuplicates: true,
  });
}

export async function projectMemberIds(
  tx: Prisma.TransactionClient,
  projectId: string,
  exceptUserId?: string
): Promise<string[]> {
  const members = await tx.projectMember.findMany({
    where: { projectId, ...(exceptUserId ? { userId: { not: exceptUserId } } : {}) },
    select: { userId: true },
  });
  return members.map(({ userId }) => userId);
}

export async function listNotifications(user: AuthenticatedUser | null | undefined) {
  assertHasRole(user, ROLES);
  const projectAccess = user.role === "admin" ? {} : {
    OR: [
      { projectId: null },
      { project: { members: { some: { userId: user.id } } } },
    ],
  };
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: user.id, ...projectAccess },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { project: { select: { code: true } } },
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null, ...projectAccess } }),
  ]);
  return {
    unreadCount,
    notifications: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      href: row.href,
      projectCode: row.project?.code ?? null,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
    })),
  };
}

export async function markNotificationRead(
  user: AuthenticatedUser | null | undefined,
  notificationId: string
): Promise<void> {
  assertHasRole(user, ROLES);
  const row = await prisma.notification.findFirst({ where: { id: notificationId, userId: user.id }, select: { projectId: true } });
  if (!row) throw new ApiError(404, "not_found", "Notification not found.");
  if (row.projectId) await assertProjectAccess(user, row.projectId, ROLES);
  await prisma.notification.updateMany({
    where: { id: notificationId, userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(user: AuthenticatedUser | null | undefined): Promise<void> {
  assertHasRole(user, ROLES);
  const projectAccess = user.role === "admin" ? {} : {
    OR: [
      { projectId: null },
      { project: { members: { some: { userId: user.id } } } },
    ],
  };
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null, ...projectAccess },
    data: { readAt: new Date() },
  });
}
