import type { Escalation, Prisma } from "@prisma/client";
import {
  escalationLinkTypeSchema, teamRoleSchema, type createEscalationSchema, type EscalationDto,
  type EscalationLinkType,
} from "@nirman/shared";
import type { z } from "zod";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, type PageRequest } from "@/lib/pagination";
import { assertActivityLink, assertChangeRequestLink, interactionVisibility } from "@/modules/interactions/access";
import { recordInteraction } from "@/modules/interactions/service";
import { notifyEscalation } from "@/modules/notifications/workflow-events";
import type { StaffRole } from "@nirman/shared";

type StaffIdentity = { id: string; role: StaffRole };
type CreateEscalation = z.output<typeof createEscalationSchema>;
type EscalationAction = "create" | "comment" | "resolve";

function toEscalation(row: Escalation): EscalationDto {
  return {
    ...row, againstRole: teamRoleSchema.parse(row.againstRole), linkedType: escalationLinkTypeSchema.nullable().parse(row.linkedType),
    resolvedAt: row.resolvedAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(),
  };
}

async function assertLinkedRecord(
  tx: Prisma.TransactionClient, projectId: string, type: EscalationLinkType, id: string, actor: StaffIdentity,
): Promise<void> {
  let record: { id: string } | null;
  const select = { id: true };
  const where = { id, projectId };
  switch (type) {
    case "ACTIVITY": return assertActivityLink(tx, projectId, id);
    case "CHANGE_REQUEST": return assertChangeRequestLink(tx, projectId, id);
    case "INTERACTION":
      record = await tx.interaction.findFirst({ where: { ...where, ...interactionVisibility(actor) }, select });
      break;
    case "MILESTONE": record = await tx.milestone.findFirst({ where, select }); break;
    case "REPORT": record = await tx.reportSnapshot.findFirst({ where, select }); break;
    case "SUBMISSION": record = await tx.submission.findFirst({ where, select }); break;
  }
  if (!record) throw new ApiError(400, "invalid_input", "Choose a linked record you can view on this project.", {
    linkedId: "Choose a record on this project.",
  });
}

const noteLabels: Record<EscalationAction, string> = {
  create: "Escalation raised",
  comment: "Escalation comment",
  resolve: "Escalation resolved",
};

async function recordStep(
  tx: Prisma.TransactionClient,
  row: Escalation,
  authorId: string,
  action: EscalationAction,
  text: string,
  meta: AuditRequestMeta,
) {
  const note = await recordInteraction(tx, {
    projectId: row.projectId,
    authorId,
    type: "NOTE",
    occurredAt: new Date(),
    summary: `${noteLabels[action]} (${row.id}): ${text}`,
    activityId: row.linkedType === "ACTIVITY" ? row.linkedId : null,
    changeRequestId: row.linkedType === "CHANGE_REQUEST" ? row.linkedId : null,
  }, [], meta, row.id);

  await tx.auditLog.create({
    data: {
      ...meta, actorId: authorId, entityType: "escalation", entityId: row.id, action,
      afterJson: action === "comment"
        ? { projectId: row.projectId, interactionId: note.id, comment: text }
        : { ...toEscalation(row), interactionId: note.id },
    },
  });
  return note;
}

export async function raiseEscalation(actor: StaffIdentity, projectId: string, data: CreateEscalation, meta: AuditRequestMeta) {
  const { row, note } = await prisma.$transaction(async (tx) => {
    if (data.linkedType && data.linkedId) await assertLinkedRecord(tx, projectId, data.linkedType, data.linkedId, actor);
    const row = await tx.escalation.create({ data: { ...data, projectId, raisedById: actor.id } });
    const note = await recordStep(tx, row, actor.id, "create", row.reason, meta);
    return { row, note };
  });
  await notifyEscalation(note, projectId, "create", meta);
  return toEscalation(row);
}

export async function listEscalations(where: Prisma.EscalationWhereInput, page: PageRequest) {
  const [rows, total] = await prisma.$transaction([
    prisma.escalation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.offset,
      take: page.limit,
    }),
    prisma.escalation.count({ where }),
  ]);
  return { escalations: rows.map(toEscalation), page: pageInfo(page, total, rows.length) };
}

export async function commentOnEscalation(row: Escalation, authorId: string, comment: string, meta: AuditRequestMeta) {
  const note = await prisma.$transaction((tx) => recordStep(tx, row, authorId, "comment", comment, meta));
  await notifyEscalation(note, row.projectId, "comment", meta);
  return { interactionId: note.id };
}

export async function resolveEscalation(id: string, authorId: string, resolution: string, meta: AuditRequestMeta) {
  const { row, note } = await prisma.$transaction(async (tx) => {
    const change = await tx.escalation.updateMany({
      where: { id, status: "OPEN" },
      data: { status: "RESOLVED", resolution, resolvedById: authorId, resolvedAt: new Date() },
    });
    const row = await tx.escalation.findUniqueOrThrow({ where: { id } });
    if (!change.count) {
      if (row.resolvedById === authorId && row.resolution === resolution) return { row, note: null };
      throw new ApiError(409, "conflict", "This escalation has already been resolved.");
    }
    return { row, note: await recordStep(tx, row, authorId, "resolve", resolution, meta) };
  });
  if (note) await notifyEscalation(note, row.projectId, "resolve", meta);
  return toEscalation(row);
}
