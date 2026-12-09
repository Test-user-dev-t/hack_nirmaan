import type { InteractionAck, Prisma } from "@prisma/client";
import {
  createInteractionSchema,
  interactionQuerySchema,
  type AuthenticatedUser,
  type InteractionAckDto,
  type InteractionDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import { interactionMentioned } from "@/modules/notifications/events";
import {
  assertMentionAccess,
  interactionAccessFilter,
  type InteractionParent,
} from "./access";

const include = {
  acknowledgements: { orderBy: { userId: "asc" } },
} as const satisfies Prisma.InteractionInclude;

function toAckDto(row: InteractionAck): InteractionAckDto {
  return {
    interactionId: row.interactionId,
    userId: row.userId,
    requiredAt: row.requiredAt.toISOString(),
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
  };
}

function toInteractionDto(row: Prisma.InteractionGetPayload<{ include: typeof include }>): InteractionDto {
  return {
    ...row,
    occurredAt: row.occurredAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    acknowledgements: row.acknowledgements.map(toAckDto),
  };
}

export async function createInteraction(
  user: AuthenticatedUser,
  { mentionedUserIds, ...data }: ReturnType<typeof createInteractionSchema.parse>,
  meta: AuditRequestMeta,
) {
  const attachments = [...new Set(data.attachments)];

  const interaction = await prisma.$transaction(async (tx) => {
    if ("projectId" in data) {
      const { projectId, activityId, changeRequestId } = data;
      if (activityId && !await tx.activity.count({ where: { id: activityId, milestone: { projectId } } })) {
        throw new ApiError(400, "invalid_input", "Choose an activity from this project.", { activityId: "Activity is outside this project." });
      }
      if (changeRequestId && !await tx.changeRequest.count({ where: { id: changeRequestId, projectId } })) {
        throw new ApiError(400, "invalid_input", "Choose a change request from this project.", { changeRequestId: "Change request is outside this project." });
      }
    }

    if (attachments.length && attachments.length !== await tx.uploadedPhoto.count({
      where: { blobName: { in: attachments }, uploadedById: user.id },
    })) {
      throw new ApiError(400, "invalid_input", "Attach files you have uploaded and confirmed.", { attachments: "Use your own confirmed uploads." });
    }
    await assertMentionAccess(tx, data, mentionedUserIds);

    const row = await tx.interaction.create({
      data: {
        ...data,
        attachments,
        occurredAt: new Date(data.occurredAt),
        authorId: user.id,
        acknowledgements: { create: mentionedUserIds.map((userId) => ({ userId })) },
      },
      include,
    });
    await tx.auditLog.create({
      data: {
        ...meta,
        actorId: user.id,
        entityType: "interaction",
        entityId: row.id,
        action: "create",
        afterJson: {
          projectId: row.projectId, opportunityId: row.opportunityId, activityId: row.activityId,
          changeRequestId: row.changeRequestId, type: row.type, occurredAt: row.occurredAt.toISOString(),
          attachments, mentionedUserIds,
        },
      },
    });
    return row;
  });
  await interactionMentioned(interaction, mentionedUserIds);
  return toInteractionDto(interaction);
}

async function list(
  where: Prisma.InteractionWhereInput,
  query: ReturnType<typeof interactionQuerySchema.parse>,
) {
  const { type, activityId, changeRequestId, ...pagination } = query;
  const page = parsePage(pagination);
  const filter: Prisma.InteractionWhereInput = {
    ...where,
    type,
    activityId,
    changeRequestId,
    ...(page.q ? { summary: { contains: plainSearch(page.q), mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.interaction.findMany({
      where: filter,
      include,
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: page.offset,
      take: page.limit,
    }),
    prisma.interaction.count({ where: filter }),
  ]);
  return { items: rows.map(toInteractionDto), page: pageInfo(page, total, rows.length) };
}

export function listInteractions(
  user: AuthenticatedUser,
  parent: InteractionParent,
  query: ReturnType<typeof interactionQuerySchema.parse>,
) {
  return list({ ...parent, ...interactionAccessFilter(user) }, query);
}

export function listUnacknowledged(user: AuthenticatedUser, query: ReturnType<typeof interactionQuerySchema.parse>) {
  return list({
    ...interactionAccessFilter(user),
    acknowledgements: { some: { userId: user.id, acknowledgedAt: null } },
  }, query);
}

export async function acknowledgeInteraction(user: AuthenticatedUser, interactionId: string, meta: AuditRequestMeta) {
  const key = { interactionId, userId: user.id };
  return prisma.$transaction(async (tx) => {
    const pending = await tx.interactionAck.findUnique({ where: { interactionId_userId: key } });
    if (!pending) throw new ApiError(403, "forbidden", "You were not asked to acknowledge this interaction.");
    if (pending.acknowledgedAt) return toAckDto(pending);

    const acknowledgedAt = new Date(Math.max(Date.now(), pending.requiredAt.getTime()));
    const { count } = await tx.interactionAck.updateMany({
      where: { ...key, acknowledgedAt: null, interaction: interactionAccessFilter(user) },
      data: { acknowledgedAt },
    });
    const row = await tx.interactionAck.findUniqueOrThrow({ where: { interactionId_userId: key } });
    if (!row.acknowledgedAt) throw new ApiError(403, "forbidden", "You do not have access to this interaction.");
    if (count) {
      await tx.auditLog.create({
        data: {
          ...meta,
          actorId: user.id,
          entityType: "interaction",
          entityId: interactionId,
          action: "acknowledge",
          beforeJson: { acknowledgedAt: null },
          afterJson: { ...key, acknowledgedAt: row.acknowledgedAt.toISOString() },
        },
      });
    }
    return toAckDto(row);
  });
}
