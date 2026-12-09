import type { Interaction, InteractionAck, Prisma } from "@prisma/client";
import {
  createInteractionSchema,
  interactionListQuerySchema,
  type InteractionAckDto,
  type InteractionDto,
} from "@nirman/shared";
import type { z } from "zod";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, type PageRequest } from "@/lib/pagination";
import { ProjectInputError } from "@/modules/projects/errors";
import { assertOwnedBlobKey } from "@/modules/storage/service";
import type { AuthenticatedUser } from "@/lib/permissions";
import { assertReadersCanAccess, interactionScope, pendingAckScope } from "./access";

const includeAcks = { acks: { orderBy: { userId: "asc" } } } as const;

type InteractionInput = z.output<typeof createInteractionSchema>;
export type InteractionFilters = z.output<typeof interactionListQuerySchema> & {
  authorId?: string;
  activityId?: string;
  changeRequestId?: string;
};

function toAckDto(row: InteractionAck): InteractionAckDto {
  return {
    ...row,
    requiredAt: row.requiredAt.toISOString(),
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
  };
}

function toInteractionDto(row: Interaction & { acks: InteractionAck[] }): InteractionDto {
  return {
    ...row,
    occurredAt: row.occurredAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    acks: row.acks.map(toAckDto),
  };
}

export async function createInteraction(
  user: AuthenticatedUser,
  { acknowledgeUserIds, ...input }: InteractionInput,
  meta: AuditRequestMeta,
): Promise<InteractionDto> {
  return prisma.$transaction(async (tx) => {
    const attachments = [...new Set(input.attachments)];
    for (const key of attachments) assertOwnedBlobKey(user, key);

    const [activity, request, confirmedCount] = await Promise.all([
      input.activityId == null || tx.activity.count({
        where: { id: input.activityId, milestone: { projectId: input.projectId ?? undefined } },
      }),
      input.changeRequestId == null || tx.changeRequest.count({
        where: { id: input.changeRequestId, projectId: input.projectId ?? undefined },
      }),
      attachments.length === 0 ? 0 : tx.uploadedPhoto.count({
        where: { blobName: { in: attachments }, uploadedById: user.id },
      }),
    ]);
    if (!activity) throw new ProjectInputError("Choose a line item from this project.", "activityId");
    if (!request) throw new ProjectInputError("Choose a change request from this project.", "changeRequestId");
    if (confirmedCount !== attachments.length) {
      throw new ProjectInputError("Confirm every attachment through storage before saving.", "attachments");
    }
    await assertReadersCanAccess(tx, acknowledgeUserIds, input);

    return appendInteraction(tx, {
      ...input,
      attachments,
      authorId: user.id,
      acks: { create: acknowledgeUserIds.map((userId) => ({ userId })) },
    }, meta);
  });
}

/** Append an entry and its audit records after the caller has validated the anchors and links. */
export async function appendInteraction(
  tx: Prisma.TransactionClient,
  data: Prisma.InteractionUncheckedCreateInput,
  meta: AuditRequestMeta,
) {
  const row = await tx.interaction.create({ data, include: includeAcks });
  const dto = toInteractionDto(row);
  const { acks, ...interaction } = dto;
  await tx.auditLog.createMany({
    data: [
      { ...meta, actorId: row.authorId, entityType: "interaction", entityId: row.id, action: "create", afterJson: interaction },
      ...acks.map((ack) => ({
        ...meta, actorId: row.authorId, entityType: "interaction_ack", entityId: ack.id, action: "require", afterJson: { ...ack },
      })),
    ],
  });
  return dto;
}

export async function listInteractions(user: AuthenticatedUser, filters: InteractionFilters, page: PageRequest) {
  const { projectId, opportunityId, type, authorId, activityId, changeRequestId, from, to } = filters;
  const where: Prisma.InteractionWhereInput = {
    ...interactionScope(user), projectId, opportunityId, type, authorId, activityId, changeRequestId,
    occurredAt: { gte: from, lte: to },
  };
  const [rows, total] = await Promise.all([
    prisma.interaction.findMany({
      where, include: includeAcks, orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: page.limit, skip: page.offset,
    }),
    prisma.interaction.count({ where }),
  ]);
  return { interactions: rows.map(toInteractionDto), page: pageInfo(page, total, rows.length) };
}

export async function assertRequiredReader(userId: string, interactionId: string): Promise<void> {
  const required = await prisma.interactionAck.count({ where: { userId, interactionId } });
  if (!required) throw new ApiError(403, "forbidden", "Only a required reader may acknowledge this interaction.");
}

export async function acknowledgeInteraction(user: AuthenticatedUser, interactionId: string, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const key = { interactionId, userId: user.id };
    const { count } = await tx.interactionAck.updateMany({
      where: { ...key, ...pendingAckScope(user) },
      data: { acknowledgedAt: new Date() },
    });
    const row = await tx.interactionAck.findFirst({ where: { ...key, interaction: interactionScope(user) } });
    if (!row) throw new ApiError(404, "not_found", "Required acknowledgement not found.");
    const ack = toAckDto(row);
    if (count) {
      await tx.auditLog.create({
        data: {
          ...meta, actorId: user.id, entityType: "interaction_ack", entityId: ack.id, action: "acknowledge",
          beforeJson: { acknowledgedAt: null }, afterJson: { ...ack },
        },
      });
    }
    return { ack };
  });
}

export async function listUnacknowledged(user: AuthenticatedUser, page: PageRequest) {
  const where = pendingAckScope(user);
  const [rows, total] = await Promise.all([
    prisma.interactionAck.findMany({
      where, include: { interaction: true }, orderBy: [{ requiredAt: "asc" }, { id: "asc" }],
      take: page.limit, skip: page.offset,
    }),
    prisma.interactionAck.count({ where }),
  ]);
  return {
    interactions: rows.map(({ interaction, ...ack }) => toInteractionDto({ ...interaction, acks: [ack] })),
    page: pageInfo(page, total, rows.length),
  };
}
