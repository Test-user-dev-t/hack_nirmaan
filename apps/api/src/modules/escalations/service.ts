import type { Escalation, Prisma } from "@prisma/client";
import {
  escalationAgainstRoleSchema,
  escalationQuerySchema,
  type CreateEscalationInput,
  type AuthenticatedUser,
  type EscalationDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import { escalationChanged } from "@/modules/notifications/events";

export const ESCALATION_CREATOR_ROLES = ["partnership", "ops"] as const;

function toEscalationDto(row: Escalation): EscalationDto {
  const { linkedRecordType, linkedRecordId, ...rest } = row;
  return {
    ...rest,
    againstRole: escalationAgainstRoleSchema.parse(row.againstRole),
    linkedRecord: linkedRecordType && linkedRecordId ? { type: linkedRecordType, id: linkedRecordId } : null,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
  };
}

async function linkedRecordExists(
  tx: Prisma.TransactionClient,
  projectId: string,
  record: NonNullable<EscalationDto["linkedRecord"]>,
) {
  const where = { id: record.id, projectId };
  switch (record.type) {
    case "ACTIVITY":
      return tx.activity.count({ where: { id: record.id, milestone: { projectId } } });
    case "CHANGE_REQUEST":
      return tx.changeRequest.count({ where });
    case "INTERACTION":
      return tx.interaction.count({ where });
    case "MILESTONE":
      return tx.milestone.count({ where });
    case "REPORT":
      return tx.reportSnapshot.count({ where });
    case "SUBMISSION":
      return tx.submission.count({ where });
    case "TASK":
      return tx.task.count({ where });
  }
}

export async function createEscalation(
  user: AuthenticatedUser,
  { linkedRecord, ...input }: CreateEscalationInput,
  meta: AuditRequestMeta,
) {
  const dto = await prisma.$transaction(async (tx) => {
    if (linkedRecord && !await linkedRecordExists(tx, input.projectId, linkedRecord)) {
      throw new ApiError(400, "invalid_input", "Choose a record from this project.", { linkedRecord: "Record is outside this project." });
    }
    const escalation = toEscalationDto(await tx.escalation.create({
      data: {
        ...input,
        raisedById: user.id,
        linkedRecordType: linkedRecord?.type,
        linkedRecordId: linkedRecord?.id,
      },
    }));
    await tx.auditLog.create({
      data: {
        ...meta,
        actorId: user.id,
        entityType: "escalation",
        entityId: escalation.id,
        action: "create",
        afterJson: { ...escalation },
      },
    });
    return escalation;
  });
  await escalationChanged(dto);
  return dto;
}

export async function listEscalations(
  query: ReturnType<typeof escalationQuerySchema.parse>,
  scope: Prisma.EscalationWhereInput = {},
) {
  const { projectId, status, ...pagination } = query;
  const page = parsePage(pagination);
  const search = page.q ? plainSearch(page.q) : undefined;
  const where: Prisma.EscalationWhereInput = {
    ...scope,
    projectId,
    status,
    ...(search ? { OR: [
      { reason: { contains: search, mode: "insensitive" } },
      { resolution: { contains: search, mode: "insensitive" } },
    ] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.escalation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.offset,
      take: page.limit,
    }),
    prisma.escalation.count({ where }),
  ]);
  return { items: rows.map(toEscalationDto), page: pageInfo(page, total, rows.length) };
}

export async function resolveEscalation(user: AuthenticatedUser, id: string, resolution: string, meta: AuditRequestMeta) {
  const dto = await prisma.$transaction(async (tx) => {
    const { count } = await tx.escalation.updateMany({
      where: { id, status: "OPEN" },
      data: { status: "RESOLVED", resolution, resolvedById: user.id, resolvedAt: new Date() },
    });
    const row = await tx.escalation.findUnique({ where: { id } });
    if (!row) throw new ApiError(404, "not_found", "Escalation not found.");
    if (!count) throw new ApiError(409, "conflict", "This escalation has already been resolved.");
    const escalation = toEscalationDto(row);
    await tx.auditLog.create({
      data: {
        ...meta,
        actorId: user.id,
        entityType: "escalation",
        entityId: id,
        action: "resolve",
        beforeJson: { status: "OPEN" },
        afterJson: { ...escalation },
      },
    });
    return escalation;
  });
  await escalationChanged(dto);
  return dto;
}
