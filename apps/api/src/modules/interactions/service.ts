import type { InteractionAck, Prisma } from "@prisma/client";
import type { createInteractionSchema, InteractionAckDto, InteractionDto, StaffRole } from "@nirman/shared";
import type { z } from "zod";
import { ApiError } from "@/http/errors";
import { type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, type PageRequest } from "@/lib/pagination";
import { notifyRequiredReaders } from "@/modules/notifications/workflow-events";
import { createReadSasUrl } from "@/modules/storage/blob";
import { assertActivityLink, assertChangeRequestLink, assertRequiredReaders, interactionVisibility } from "./access";

type InteractionRow = Prisma.InteractionGetPayload<{ include: { acks: true } }>;
type CreateInteraction = z.output<typeof createInteractionSchema>;
type InteractionEntry = Omit<Prisma.InteractionUncheckedCreateInput, "acks">;

export function toAck(row: InteractionAck): InteractionAckDto {
  return { ...row, requiredAt: row.requiredAt.toISOString(), acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null };
}

function toInteraction(row: InteractionRow): InteractionDto {
  return { ...row, occurredAt: row.occurredAt.toISOString(), createdAt: row.createdAt.toISOString(), acks: row.acks.map(toAck) };
}

/** Shared by the conversation endpoints and each escalation step. */
export async function recordInteraction(
  tx: Prisma.TransactionClient,
  data: InteractionEntry,
  acknowledgeUserIds: string[],
  meta: AuditRequestMeta,
  escalationId?: string,
): Promise<InteractionRow> {
  const row = await tx.interaction.create({
    data: { ...data, acks: { create: acknowledgeUserIds.map((userId) => ({ userId })) } },
    include: { acks: true },
  });
  const { acks, ...interaction } = toInteraction(row);
  await tx.auditLog.createMany({
    data: [
      {
        ...meta, actorId: row.authorId, entityType: "interaction", entityId: row.id, action: "create",
        afterJson: { ...interaction, ...(escalationId ? { escalationId } : {}) },
      },
      ...acks.map((ack) => ({
        ...meta, actorId: row.authorId, entityType: "interaction_ack", entityId: ack.id, action: "require",
        afterJson: { ...ack },
      })),
    ],
  });
  return row;
}

async function assertConfirmedAttachments(tx: Prisma.TransactionClient, authorId: string, keys: string[]): Promise<void> {
  if (!keys.length) return;
  const confirmed = await tx.uploadedPhoto.count({ where: { blobName: { in: keys }, uploadedById: authorId } });
  if (confirmed !== keys.length) {
    throw new ApiError(400, "invalid_input", "Confirm your uploads before attaching them.", {
      attachments: "Use blob keys from your confirmed uploads.",
    });
  }
}

export async function createInteraction(authorId: string, data: CreateInteraction, meta: AuditRequestMeta): Promise<InteractionDto> {
  const { acknowledgeUserIds, ...entry } = data;
  const attachments = [...new Set(entry.attachments)];
  const row = await prisma.$transaction(async (tx) => {
    if (entry.projectId && entry.activityId) await assertActivityLink(tx, entry.projectId, entry.activityId);
    if (entry.projectId && entry.changeRequestId) await assertChangeRequestLink(tx, entry.projectId, entry.changeRequestId);
    await assertConfirmedAttachments(tx, authorId, attachments);
    await assertRequiredReaders(tx, acknowledgeUserIds, entry);
    return recordInteraction(tx, { ...entry, attachments, authorId }, acknowledgeUserIds, meta);
  });
  await notifyRequiredReaders(row, acknowledgeUserIds, meta);
  return toInteraction(row);
}

async function list(where: Prisma.InteractionWhereInput, page: PageRequest, ackUserId?: string) {
  const [rows, total] = await prisma.$transaction([
    prisma.interaction.findMany({
      where,
      include: { acks: { where: { userId: ackUserId }, orderBy: { userId: "asc" } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: page.offset,
      take: page.limit,
    }),
    prisma.interaction.count({ where }),
  ]);
  return { interactions: rows.map(toInteraction), page: pageInfo(page, total, rows.length) };
}

export function listInteractions(user: { id: string; role: StaffRole }, filters: Prisma.InteractionWhereInput, page: PageRequest) {
  return list({ AND: [interactionVisibility(user), filters] }, page);
}

export function listUnacknowledged(user: { id: string; role: StaffRole }, page: PageRequest) {
  return list({ ...interactionVisibility(user), acks: { some: { userId: user.id, acknowledgedAt: null } } }, page, user.id);
}

export async function acknowledgeInteraction(id: string, userId: string, meta: AuditRequestMeta): Promise<InteractionAckDto> {
  return prisma.$transaction(async (tx) => {
    const where = { interactionId_userId: { interactionId: id, userId } };
    const ack = await tx.interactionAck.findUnique({ where });
    if (!ack) throw new ApiError(403, "forbidden", "You are not a required reader for this interaction.");
    if (ack.acknowledgedAt) return toAck(ack);

    const acknowledgedAt = new Date(Math.max(Date.now(), ack.requiredAt.getTime()));
    const changed = await tx.interactionAck.updateMany({
      where: { id: ack.id, acknowledgedAt: null },
      data: { acknowledgedAt },
    });
    const result = toAck(await tx.interactionAck.findUniqueOrThrow({ where }));
    if (changed.count) {
      await tx.auditLog.create({
        data: {
          ...meta, actorId: userId, entityType: "interaction_ack", entityId: ack.id, action: "acknowledge",
          afterJson: { ...result },
        },
      });
    }
    return result;
  });
}

export async function readAttachment(attachments: string[], blobName: string) {
  if (!attachments.includes(blobName)) throw new ApiError(404, "not_found", "Attachment not found.");
  const { url, expiresAt } = await createReadSasUrl(blobName);
  return { readUrl: url, expiresAt };
}
