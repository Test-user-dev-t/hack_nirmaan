import type { Escalation, Prisma } from "@prisma/client";
import {
  createEscalationSchema,
  escalationLinkTypeSchema,
  escalationListQuerySchema,
  teamRoleSchema,
  type EscalationDto,
} from "@nirman/shared";
import type { z } from "zod";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, type PageRequest } from "@/lib/pagination";
import type { AuthenticatedUser } from "@/lib/permissions";
import { interactionScope } from "@/modules/interactions/access";
import { appendInteraction } from "@/modules/interactions/service";
import { ProjectInputError } from "@/modules/projects/errors";

type EscalationInput = z.output<typeof createEscalationSchema>;
type EscalationAction = "raised" | "commented" | "resolved";

function toEscalationDto(row: Escalation): EscalationDto {
  return {
    ...row,
    againstRole: teamRoleSchema.parse(row.againstRole),
    linkedType: row.linkedType === null ? null : escalationLinkTypeSchema.parse(row.linkedType),
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
  };
}

function countLinkedRecord(
  tx: Prisma.TransactionClient,
  user: AuthenticatedUser,
  projectId: string,
  type: NonNullable<EscalationInput["linkedType"]>,
  id: string,
) {
  switch (type) {
    case "ACTIVITY": return tx.activity.count({ where: { id, milestone: { projectId } } });
    case "CHANGE_REQUEST": return tx.changeRequest.count({ where: { id, projectId } });
    case "INTERACTION": return tx.interaction.count({ where: { id, projectId, ...interactionScope(user) } });
    case "MILESTONE": return tx.milestone.count({ where: { id, projectId } });
    case "REPORT": return tx.reportSnapshot.count({ where: { id, projectId } });
    case "SUBMISSION": return tx.submission.count({ where: { id, projectId } });
  }
}

async function recordStep(
  tx: Prisma.TransactionClient,
  user: AuthenticatedUser,
  row: Escalation,
  step: EscalationAction,
  note: string,
  meta: AuditRequestMeta,
) {
  const interaction = await appendInteraction(tx, {
    projectId: row.projectId,
    activityId: row.linkedType === "ACTIVITY" ? row.linkedId : null,
    changeRequestId: row.linkedType === "CHANGE_REQUEST" ? row.linkedId : null,
    authorId: user.id,
    type: "NOTE",
    occurredAt: step === "commented" ? new Date() : row.resolvedAt ?? row.createdAt,
    summary: `Escalation ${step} (${row.id})\n${note}`,
  }, meta);
  const escalation = toEscalationDto(row);
  await tx.auditLog.create({
    data: {
      ...meta, actorId: user.id, entityType: "escalation", entityId: row.id,
      action: { raised: "create", commented: "comment", resolved: "resolve" }[step],
      ...(step === "resolved" ? { beforeJson: { status: "OPEN" } } : {}),
      afterJson: { ...escalation, interactionId: interaction.id },
    },
  });
  return { escalation, interaction };
}

export async function raiseEscalation(
  user: AuthenticatedUser,
  projectId: string,
  data: EscalationInput,
  meta: AuditRequestMeta,
) {
  return prisma.$transaction(async (tx) => {
    if (data.linkedType && data.linkedId && !(await countLinkedRecord(tx, user, projectId, data.linkedType, data.linkedId))) {
      throw new ProjectInputError("Choose a record you can access in this project.", "linkedId");
    }
    const row = await tx.escalation.create({ data: { ...data, projectId, raisedById: user.id } });
    return recordStep(tx, user, row, "raised", row.reason, meta);
  });
}

export async function listEscalations(filters: z.output<typeof escalationListQuerySchema>, page: PageRequest) {
  const where = { projectId: filters.projectId, status: filters.status };
  const [rows, total] = await Promise.all([
    prisma.escalation.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: page.limit, skip: page.offset,
    }),
    prisma.escalation.count({ where }),
  ]);
  return { escalations: rows.map(toEscalationDto), page: pageInfo(page, total, rows.length) };
}

export async function findEscalation(id: string) {
  const row = await prisma.escalation.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "not_found", "Escalation not found.");
  return row;
}

export function commentOnEscalation(user: AuthenticatedUser, id: string, comment: string, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.escalation.findUniqueOrThrow({ where: { id } });
    return recordStep(tx, user, row, "commented", comment, meta);
  });
}

export async function resolveEscalation(user: AuthenticatedUser, id: string, resolution: string, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.escalation.updateMany({
      where: { id, status: "OPEN" },
      data: { status: "RESOLVED", resolvedById: user.id, resolvedAt: new Date(), resolution },
    });
    if (!count) throw new ApiError(409, "conflict", "This escalation has already been resolved.");
    const row = await tx.escalation.findUniqueOrThrow({ where: { id } });
    return recordStep(tx, user, row, "resolved", resolution, meta);
  });
}
