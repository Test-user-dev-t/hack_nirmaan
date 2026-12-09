import { Prisma, type DonorDecision } from "@prisma/client";
import { z } from "zod";
import {
  ROLES,
  changeRequestParamsSchema,
  changeRequestWorkflowQuerySchema,
  createChangeRequestWorkflowSchema,
  forwardChangeRequestSchema,
  saveLineItemSchema,
  parseDateOnly,
  recordDonorDecisionSchema,
  roleSchema,
  toDateOnly,
  withdrawChangeRequestSchema,
  type ChangeRequestWorkflowDto,
  type DonorDecisionDto,
  type RequestDecisionDto,
  type RequestStatus,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import { assertHasRole, assertProjectAccess, assertProjectInputAccess, AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { assertOwnedBlobKey } from "@/modules/storage/service";

export const CHANGE_REQUEST_MAKER_ROLES = ["partnership", "ops"] as const;
export const CHANGE_REQUEST_FORWARDER_ROLES = ["partnership"] as const;

export const requestDecisionBy = { select: { id: true, name: true } } as const;

const requestDetails = {
  project: { select: { name: true } },
  raisedBy: { select: { id: true, name: true, role: true } },
  decision: { include: { by: requestDecisionBy } },
} satisfies Prisma.ChangeRequestInclude;

type ChangeRequestRow = Prisma.ChangeRequestGetPayload<{ include: typeof requestDetails }>;

export function toRequestDecisionDto(
  decision: { by: RequestDecisionDto["by"]; note: string; createdAt: Date } | null
): RequestDecisionDto | null {
  return decision && { by: decision.by, note: decision.note, at: decision.createdAt.toISOString() };
}

/** The legacy account request workflow models pending as the absence of a decision. */
export function requestStatusFilter(status?: RequestStatus | "") {
  if (!status) return {};
  return { decision: status === "PENDING" ? null : { is: { decision: status } } };
}

function toDonorDecisionDto(row: DonorDecision): DonorDecisionDto {
  return { ...row, decidedOn: toDateOnly(row.decidedOn), createdAt: row.createdAt.toISOString() };
}

function toChangeRequestDto(row: ChangeRequestRow, donorDecisions: DonorDecisionDto[] = []): ChangeRequestWorkflowDto {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.project.name,
    kind: row.kind,
    amount: row.amount?.toFixed(2) ?? null,
    neededBy: row.neededBy ? toDateOnly(row.neededBy) : null,
    reason: row.reason,
    raisedBy: { ...row.raisedBy, role: roleSchema.parse(row.raisedBy.role) },
    status: row.status,
    activityId: row.activityId,
    attachmentBlobKey: row.attachmentBlobKey,
    forwardedAt: row.forwardedAt?.toISOString() ?? null,
    forwardedById: row.forwardedById,
    donorDecisions,
    legacyDecision: toRequestDecisionDto(row.decision),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listChangeRequests(user: AuthenticatedUser, input: { projectId?: unknown }) {
  await assertProjectInputAccess(user, input.projectId, ROLES);
  const { projectId, status, activityId, ...pageInput } = changeRequestWorkflowQuerySchema.parse(input);
  const page = parsePage(pageInput);
  const search = page.q ? { contains: plainSearch(page.q), mode: "insensitive" as const } : undefined;
  const where: Prisma.ChangeRequestWhereInput = {
    project: staffProjectFilter(user),
    projectId,
    status,
    activityId,
    ...(search && { OR: [{ reason: search }, { project: { name: search } }] }),
  };
  return prisma.$transaction(async (tx) => {
    const [rows, total] = await Promise.all([
      tx.changeRequest.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        include: requestDetails,
        skip: page.offset,
        take: page.limit,
      }),
      tx.changeRequest.count({ where }),
    ]);
    const decisions = rows.length ? await tx.donorDecision.findMany({
      where: { subjectType: "CHANGE_REQUEST", subjectId: { in: rows.map((row) => row.id) } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }) : [];
    const byRequest = new Map<string, DonorDecisionDto[]>();
    for (const decision of decisions) {
      const history = byRequest.get(decision.subjectId) ?? [];
      history.push(toDonorDecisionDto(decision));
      byRequest.set(decision.subjectId, history);
    }
    return {
      items: rows.map((row) => toChangeRequestDto(row, byRequest.get(row.id))),
      page: pageInfo(page, total, rows.length),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

const changesPlan = (kind: ChangeRequestRow["kind"]) => kind === "EXTRA_FUNDS" || kind === "TIMELINE_EXTENSION";

export async function createChangeRequest(
  user: AuthenticatedUser,
  input: { projectId?: unknown },
  meta: AuditRequestMeta,
  query: unknown
): Promise<ChangeRequestWorkflowDto> {
  await assertProjectInputAccess(user, input?.projectId, CHANGE_REQUEST_MAKER_ROLES);
  z.strictObject({}).parse(query);
  const data = createChangeRequestWorkflowSchema.parse(input);
  if (data.attachmentBlobKey) assertOwnedBlobKey(user, data.attachmentBlobKey);
  if (changesPlan(data.kind) && !data.activityId) {
    throw new ProjectInputError("Choose the line item whose budget or due date needs to change.", "activityId");
  }
  return prisma.$transaction(async (tx) => {
    if (data.activityId) {
      const activity = await tx.activity.findFirst({
        where: { id: data.activityId, archivedAt: null, milestone: { projectId: data.projectId } },
        select: { dueDate: true, startDate: true },
      });
      if (!activity) throw new ProjectInputError("Choose an active line item from this project.", "activityId");
      if (data.kind === "TIMELINE_EXTENSION" && data.neededBy) {
        assertLaterDueDate(data.neededBy, activity);
      }
    }
    const row = await tx.changeRequest.create({
      data: { ...data, raisedById: user.id },
      include: requestDetails,
    });
    const result = toChangeRequestDto(row);
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "change_request",
      entityId: row.id,
      action: "create",
      after: { ...data, neededBy: result.neededBy, status: result.status },
      ...meta,
    });
    return result;
  });
}

type WorkflowAction = "forward" | "donor-decision" | "withdraw";

export async function assertChangeRequestAccess(user: AuthenticatedUser, requestId: string, action: WorkflowAction) {
  const roles = action === "withdraw" ? CHANGE_REQUEST_MAKER_ROLES : CHANGE_REQUEST_FORWARDER_ROLES;
  assertHasRole(user, roles);
  const { id } = changeRequestParamsSchema.parse({ id: requestId });
  const row = await prisma.changeRequest.findUnique({
    where: { id },
    select: { projectId: true, raisedById: true },
  });
  if (!row) throw new ApiError(404, "not_found", "Change request not found.");
  await assertProjectAccess(user, row.projectId, roles);
  if (action === "withdraw" && row.raisedById !== user.id) {
    throw new AuthorizationError("Only the person who raised this request can withdraw it.");
  }
}

function assertLaterDueDate(neededBy: Date, activity: { startDate: Date | null; dueDate: Date | null }) {
  if (activity.startDate && neededBy < activity.startDate) {
    throw new ProjectInputError("The new due date cannot be before the line item starts.", "neededBy");
  }
  if (activity.dueDate && neededBy <= activity.dueDate) {
    throw new ProjectInputError("The new due date must be later than the current due date.", "neededBy");
  }
}

async function applyPlanChange(tx: Prisma.TransactionClient, row: ChangeRequestRow, user: AuthenticatedUser, meta: AuditRequestMeta) {
  if (!changesPlan(row.kind)) return;
  if (!row.activityId) throw new ApiError(409, "conflict", "Raise a new request linked to the line item before recording approval.");
  await tx.$queryRaw`
    SELECT a.id FROM "activity" a
    JOIN "milestone" m ON m.id = a."milestoneId"
    WHERE a.id = ${row.activityId} AND m."projectId" = ${row.projectId}
    FOR NO KEY UPDATE OF a
  `;
  const activity = await tx.activity.findFirst({
    where: { id: row.activityId, archivedAt: null, milestone: { projectId: row.projectId } },
    select: { id: true, budgetAmount: true, startDate: true, dueDate: true },
  });
  if (!activity) throw new ApiError(409, "conflict", "The line item must be active before recording approval.");

  const delta = row.kind === "EXTRA_FUNDS" ? row.amount : null;
  const dueDate = row.kind === "TIMELINE_EXTENSION" ? row.neededBy : null;
  let before: Prisma.InputJsonObject;
  let after: Prisma.InputJsonObject;
  if (delta?.gt(0)) {
    const budgetAmount = (activity.budgetAmount ?? new Prisma.Decimal(0)).add(delta).toFixed(2);
    if (!saveLineItemSchema.shape.budgetAmount.safeParse(budgetAmount).success) {
      throw new ApiError(409, "conflict", "The approved increase would exceed the maximum line item budget.");
    }
    await tx.activity.update({ where: { id: activity.id }, data: { budgetAmount } });
    before = { budgetAmount: activity.budgetAmount?.toFixed(2) ?? null };
    after = { budgetAmount };
  } else if (dueDate) {
    assertLaterDueDate(dueDate, activity);
    await tx.activity.update({ where: { id: activity.id }, data: { dueDate } });
    before = { dueDate: activity.dueDate ? toDateOnly(activity.dueDate) : null };
    after = { dueDate: toDateOnly(dueDate) };
  } else {
    throw new ApiError(409, "conflict", "The request is missing a valid budget increase or new due date.");
  }
  await writeAudit(tx, {
    actorId: user.id, entityType: "activity", entityId: activity.id, action: "change",
    before, after: { ...after, changeRequestId: row.id }, ...meta,
  });
}

export async function advanceChangeRequest(
  user: AuthenticatedUser,
  params: unknown,
  action: WorkflowAction,
  input: unknown,
  meta: AuditRequestMeta
): Promise<ChangeRequestWorkflowDto> {
  const { id } = changeRequestParamsSchema.parse(params);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "change_request" WHERE id = ${id} FOR NO KEY UPDATE`;
    const row = await tx.changeRequest.findUniqueOrThrow({ where: { id }, include: requestDetails });
    const timestamp = new Date();
    let update: Prisma.ChangeRequestUncheckedUpdateInput;
    let details: Prisma.InputJsonObject;
    let donorDecision: DonorDecisionDto | undefined;
    if (action === "forward") {
      forwardChangeRequestSchema.parse(input);
      if (row.status !== "PENDING") throw new ApiError(409, "conflict", "Only pending requests can be forwarded.");
      update = { status: "FORWARDED_TO_DONOR", forwardedAt: timestamp, forwardedById: user.id };
      details = { forwardedAt: timestamp.toISOString(), forwardedById: user.id };
    } else if (action === "withdraw") {
      const { reason } = withdrawChangeRequestSchema.parse(input);
      if (row.status !== "PENDING" && row.status !== "FORWARDED_TO_DONOR") {
        throw new ApiError(409, "conflict", "This request is already closed.");
      }
      update = { status: "WITHDRAWN" };
      details = { reason };
    } else {
      const data = recordDonorDecisionSchema.parse(input);
      assertOwnedBlobKey(user, data.evidenceBlobKey);
      if (row.status !== "FORWARDED_TO_DONOR") {
        throw new ApiError(409, "conflict", "Only requests awaiting a donor decision can be decided.");
      }
      const decidedOn = parseDateOnly(data.decidedOn);
      if (decidedOn > today()) throw new ProjectInputError("The decision date cannot be in the future.", "decidedOn");
      if (data.decision === "APPROVED") await applyPlanChange(tx, row, user, meta);
      const decision = await tx.donorDecision.create({
        data: { ...data, decidedOn, subjectType: "CHANGE_REQUEST", subjectId: id, recordedById: user.id },
      });
      donorDecision = toDonorDecisionDto(decision);
      update = { status: data.decision };
      details = { ...donorDecision };
    }

    const updated = await tx.changeRequest.update({ where: { id }, data: update, include: requestDetails });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "change_request",
      entityId: id,
      action: action === "donor-decision" ? "review" : action === "withdraw" ? "cancel" : "change",
      before: { status: row.status },
      after: { ...details, status: updated.status },
      ...meta,
    });
    return toChangeRequestDto(updated, donorDecision ? [donorDecision] : []);
  });
}
