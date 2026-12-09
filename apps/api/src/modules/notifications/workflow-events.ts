import type { Interaction, Prisma } from "@prisma/client";
import { TEAM_ROLES } from "@nirman/shared";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { notify, type NotifyInput } from "./service";

async function notifyWorkflow(
  actorId: string,
  meta: AuditRequestMeta,
  event: (tx: Prisma.TransactionClient) => NotifyInput | Promise<NotifyInput>,
): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      await notify(tx, await event(tx), { ...meta, actorId });
    });
  } catch (error) {
    console.error("Could not create workflow notification:", error);
  }
}

export function notifyRequiredReaders(row: Interaction, userIds: string[], meta: AuditRequestMeta): Promise<void> {
  if (!userIds.length) return Promise.resolve();
  return notifyWorkflow(row.authorId, meta, () => ({
    userIds,
    kind: "interaction_ack_required",
    title: "An interaction needs your acknowledgement",
    body: "Open the conversation to read and acknowledge the interaction.",
    url: row.projectId ? `/projects/${encodeURIComponent(row.projectId)}` : `/opportunities/${encodeURIComponent(row.opportunityId ?? "")}`,
    projectId: row.projectId,
    dedupeKey: `interaction-ack:${row.id}`,
  }));
}

const escalationEvents = {
  create: { kind: "escalation_raised", title: "An escalation was raised" },
  comment: { kind: "escalation_commented", title: "An admin commented on an escalation" },
  resolve: { kind: "escalation_resolved", title: "An escalation was resolved" },
} as const;

export function notifyEscalation(
  note: Interaction,
  projectId: string,
  action: keyof typeof escalationEvents,
  meta: AuditRequestMeta,
): Promise<void> {
  return notifyWorkflow(note.authorId, meta, async (tx) => {
    const users = await tx.user.findMany({
      where: {
        disabledAt: null,
        OR: [
          { role: "admin" },
          {
            role: { in: [...TEAM_ROLES] },
            projectMemberships: { some: { projectId, role: { not: "VIEWER" } } },
          },
        ],
      },
      select: { id: true },
    });
    return {
      ...escalationEvents[action],
      userIds: users.map(({ id }) => id),
      body: "Open the project conversation to see the escalation update.",
      url: `/projects/${encodeURIComponent(projectId)}`,
      projectId,
      dedupeKey: `escalation-step:${note.id}`,
    };
  });
}
