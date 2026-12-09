import type { ChangeRequestStatus } from "@nirman/shared";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";

const titles: Record<ChangeRequestStatus, string> = {
  PENDING: "A change request was raised",
  FORWARDED_TO_DONOR: "A change request was forwarded to the donor",
  APPROVED: "The donor approved a change request",
  REJECTED: "The donor rejected a change request",
  WITHDRAWN: "A change request was withdrawn",
};

export async function notifyOtherTeam(
  actor: AuthenticatedUser,
  request: { id: string; projectId: string; status: ChangeRequestStatus },
  meta: AuditRequestMeta,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const members = await tx.projectMember.findMany({
        where: {
          projectId: request.projectId,
          role: { not: "VIEWER" },
          user: { role: actor.role === "ops" ? "partnership" : "ops", disabledAt: null },
        },
        select: { userId: true },
      });
      if (!members.length) return;
      const notifications = await tx.notification.createManyAndReturn({
        data: members.map(({ userId }) => ({
          userId,
          kind: "change_request",
          title: titles[request.status],
          body: "Open the project to see the change request and its history.",
          url: `/projects/${request.projectId}`,
          projectId: request.projectId,
          dedupeKey: `change-request:${request.id}:${request.status}`,
        })),
        skipDuplicates: true,
        select: { id: true },
      });
      if (!notifications.length) return;
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          entityType: "notification",
          entityId: request.id,
          action: "notify_change_request",
          afterJson: { projectId: request.projectId, status: request.status, ids: notifications.map(({ id }) => id) },
          ...meta,
        },
      });
    });
  } catch (error) {
    console.error("Could not create change request notifications", error);
  }
}
