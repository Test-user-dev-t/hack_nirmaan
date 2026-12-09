import { Prisma, type ChangeRequest } from "@prisma/client";
import {
  canTransitionChangeRequest,
  changeRequestStatusSchema,
  createChangeRequestSchema,
  recordDonorDecisionSchema,
  toDateOnly,
  withdrawChangeRequestSchema,
  type AuthenticatedUser,
  type ChangeRequestStatus,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { AuthorizationError } from "@/lib/permissions";
import { lockProjectActivity } from "@/modules/delivery/service";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { verifyAttachment } from "./attachments";
import { notifyOtherTeam } from "./notifications";
import { assertRequestProjectExists, toChangeRequest, toDonorDecision } from "./queries";

const MAX_BUDGET = new Prisma.Decimal("999999999999.99");

async function auditRequest(
  tx: Prisma.TransactionClient,
  actorId: string,
  row: ChangeRequest,
  action: "create" | "forward" | "withdraw" | "record_donor_decision",
  meta: AuditRequestMeta,
  before?: ChangeRequestStatus,
  extra: Prisma.InputJsonObject = {},
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId, entityType: "change_request", entityId: row.id, action,
      ...(before ? { beforeJson: { status: before } } : {}),
      afterJson: { ...toChangeRequest(row), ...extra },
      ...meta,
    },
  });
}

async function lockChangeRequest(tx: Prisma.TransactionClient, projectId: string, id: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "change_request" WHERE id = ${id} AND "projectId" = ${projectId} FOR UPDATE
  `;
  if (!locked.length) throw new ApiError(404, "not_found", "Change request not found.");
  return tx.changeRequest.findUniqueOrThrow({ where: { id } });
}

function assertTransition(row: ChangeRequest, to: ChangeRequestStatus): void {
  if (!canTransitionChangeRequest(changeRequestStatusSchema.parse(row.status), to)) {
    throw new ApiError(409, "conflict", "This change request cannot make that transition.");
  }
}

export async function raiseChangeRequest(
  actor: AuthenticatedUser,
  projectId: string,
  input: unknown,
  meta: AuditRequestMeta,
) {
  const data = createChangeRequestSchema.parse(input);
  await assertRequestProjectExists(projectId);
  if (data.attachmentBlobKey) await verifyAttachment(actor, projectId, data.attachmentBlobKey, "attachmentBlobKey");
  const request = await prisma.$transaction(async (tx) => {
    const activity = data.activityId
      ? await tx.activity.findFirst({
          where: { id: data.activityId, archivedAt: null, milestone: { projectId } },
        select: { milestoneId: true, startDate: true, dueDate: true },
        })
      : null;
    if (data.activityId && !activity) throw new ProjectInputError("Choose an active line item from this project.", "activityId");
    if (data.milestoneId && (activity
      ? activity.milestoneId !== data.milestoneId
      : !(await tx.milestone.findFirst({ where: { id: data.milestoneId, projectId }, select: { id: true } })))) {
      throw new ProjectInputError("Choose a milestone from this project that matches the line item.", "milestoneId");
    }
    if (data.newDate && activity?.startDate && data.newDate < activity.startDate) {
      throw new ProjectInputError("The new date must be on or after the line item's start date.", "newDate");
    }
    if (data.type === "TIMELINE_DELAY" && data.newDate && activity?.dueDate && data.newDate < activity.dueDate) {
      throw new ProjectInputError("A delay cannot move the current end date earlier.", "newDate");
    }
    const row = await tx.changeRequest.create({
      data: { ...data, milestoneId: data.milestoneId ?? activity?.milestoneId ?? null, projectId, raisedById: actor.id },
    });
    await auditRequest(tx, actor.id, row, "create", meta);
    return row;
  });
  await notifyOtherTeam(actor, request, meta);
  return toChangeRequest(request);
}

export async function forwardChangeRequest(actor: AuthenticatedUser, projectId: string, id: string, meta: AuditRequestMeta) {
  const request = await prisma.$transaction(async (tx) => {
    const before = await lockChangeRequest(tx, projectId, id);
    assertTransition(before, "FORWARDED_TO_DONOR");
    const row = await tx.changeRequest.update({
      where: { id },
      data: { status: "FORWARDED_TO_DONOR", forwardedAt: new Date(), forwardedById: actor.id },
    });
    await auditRequest(tx, actor.id, row, "forward", meta, before.status);
    return row;
  });
  await notifyOtherTeam(actor, request, meta);
  return toChangeRequest(request);
}

async function applyApprovedChange(tx: Prisma.TransactionClient, actorId: string, request: ChangeRequest, meta: AuditRequestMeta) {
  if (!request.activityId || (!request.amount && !request.newDate)) return;
  const activity = await lockProjectActivity(tx, request.projectId, request.activityId);
  if (activity.archivedAt) throw new ApiError(409, "conflict", "Restore the line item before approving this request.");
  const budget = request.amount && (activity.budgetAmount ?? new Prisma.Decimal(0)).add(request.amount);
  if (budget?.gt(MAX_BUDGET)) {
    throw new ApiError(409, "conflict", "The increased line-item budget is larger than the supported maximum.");
  }
  if (request.newDate && activity.startDate && request.newDate < activity.startDate) {
    throw new ApiError(409, "conflict", "The requested end date is before the line item's current start date.");
  }
  if (request.type === "TIMELINE_DELAY" && request.newDate && activity.dueDate && request.newDate < activity.dueDate) {
    throw new ApiError(409, "conflict", "The current end date is later than the requested delay.");
  }
  const updated = await tx.activity.update({
    where: { id: activity.id },
    data: { ...(budget ? { budgetAmount: budget } : {}), ...(request.newDate ? { dueDate: request.newDate } : {}) },
  });
  await writeAudit(tx, {
    actorId, entityType: "activity", entityId: activity.id, action: "change",
    before: { budgetAmount: activity.budgetAmount?.toFixed(2) ?? null, dueDate: activity.dueDate && toDateOnly(activity.dueDate) },
    after: {
      changeRequestId: request.id,
      budgetAmount: updated.budgetAmount?.toFixed(2) ?? null,
      dueDate: updated.dueDate && toDateOnly(updated.dueDate),
    },
    ...meta,
  });
}

export async function decideChangeRequest(
  actor: AuthenticatedUser,
  projectId: string,
  id: string,
  input: unknown,
  meta: AuditRequestMeta,
) {
  const data = recordDonorDecisionSchema.parse(input);
  if (!data.evidenceBlobKey) throw new ProjectInputError("Attach evidence of the donor's decision.", "evidenceBlobKey");
  if (data.decidedOn > today()) throw new ProjectInputError("The decision date cannot be in the future.", "decidedOn");
  await verifyAttachment(actor, projectId, data.evidenceBlobKey, "evidenceBlobKey");
  const { request, decision } = await prisma.$transaction(async (tx) => {
    const before = await lockChangeRequest(tx, projectId, id);
    assertTransition(before, data.outcome);
    const decision = await tx.donorDecision.create({
      data: { ...data, subjectType: "CHANGE_REQUEST", subjectId: id, recordedById: actor.id },
    });
    if (data.outcome === "APPROVED") await applyApprovedChange(tx, actor.id, before, meta);
    const request = await tx.changeRequest.update({ where: { id }, data: { status: data.outcome } });
    await tx.auditLog.create({
      data: {
        actorId: actor.id, entityType: "donor_decision", entityId: decision.id, action: "record",
        afterJson: { ...toDonorDecision(decision) }, ...meta,
      },
    });
    await auditRequest(tx, actor.id, request, "record_donor_decision", meta, before.status, {
      decisionId: decision.id, note: decision.note,
    });
    return { request, decision };
  });
  await notifyOtherTeam(actor, request, meta);
  return { ...toChangeRequest(request), donorDecision: toDonorDecision(decision) };
}

export async function withdrawChangeRequest(
  actor: AuthenticatedUser,
  projectId: string,
  id: string,
  input: unknown,
  meta: AuditRequestMeta,
) {
  const request = await prisma.$transaction(async (tx) => {
    const before = await lockChangeRequest(tx, projectId, id);
    if (before.raisedById !== actor.id) throw new AuthorizationError("Only the person who raised this request can withdraw it.");
    const { reason } = withdrawChangeRequestSchema.parse(input);
    assertTransition(before, "WITHDRAWN");
    const row = await tx.changeRequest.update({ where: { id }, data: { status: "WITHDRAWN" } });
    await auditRequest(tx, actor.id, row, "withdraw", meta, before.status, { note: reason });
    return row;
  });
  await notifyOtherTeam(actor, request, meta);
  return toChangeRequest(request);
}
