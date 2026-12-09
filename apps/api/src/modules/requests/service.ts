import type { Prisma } from "@prisma/client";
import {
  ADMIN_ROLES,
  ROLES,
  changeRequestQuerySchema,
  createChangeRequestSchema,
  idSchema,
  requestDecisionSchema,
  roleSchema,
  toDateOnly,
  type ChangeRequestDto,
  type RequestDecisionDto,
  type RequestStatus,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, assertProjectInputAccess, AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";

export const CHANGE_REQUEST_MAKER_ROLES = ["partnership", "ops"] as const;

export const requestDecisionBy = { select: { id: true, name: true } } as const;

const requestDetails = {
  project: { select: { name: true } },
  raisedBy: { select: { id: true, name: true, role: true } },
  decision: { include: { by: requestDecisionBy } },
} satisfies Prisma.ChangeRequestInclude;

export function toRequestDecisionDto(
  decision: { by: RequestDecisionDto["by"]; note: string; createdAt: Date } | null
): RequestDecisionDto | null {
  return decision && { by: decision.by, note: decision.note, at: decision.createdAt.toISOString() };
}

/** Both request tables model pending as the absence of a decision. */
export function requestStatusFilter(status?: RequestStatus | "") {
  if (!status) return {};
  return { decision: status === "PENDING" ? null : { is: { decision: status } } };
}

function toChangeRequestDto(row: Prisma.ChangeRequestGetPayload<{ include: typeof requestDetails }>): ChangeRequestDto {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.project.name,
    kind: row.kind,
    amount: row.amount?.toFixed(2) ?? null,
    neededBy: row.neededBy ? toDateOnly(row.neededBy) : null,
    reason: row.reason,
    raisedBy: { ...row.raisedBy, role: roleSchema.parse(row.raisedBy.role) },
    status: row.decision?.decision ?? "PENDING",
    decision: toRequestDecisionDto(row.decision),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listChangeRequests(
  user: AuthenticatedUser,
  input: { projectId?: unknown }
): Promise<{ items: ChangeRequestDto[] }> {
  await assertProjectInputAccess(user, input.projectId, ROLES);
  const project = staffProjectFilter(user);
  const { projectId, status } = changeRequestQuerySchema.parse(input);
  const requests = await prisma.changeRequest.findMany({
    where: { project, ...(projectId ? { projectId } : {}), ...requestStatusFilter(status) },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: requestDetails,
  });
  return { items: requests.map(toChangeRequestDto) };
}

export async function createChangeRequest(
  user: AuthenticatedUser,
  input: { projectId?: unknown },
  meta: AuditRequestMeta
): Promise<ChangeRequestDto> {
  await assertProjectInputAccess(user, input?.projectId, CHANGE_REQUEST_MAKER_ROLES);
  const data = createChangeRequestSchema.parse(input);
  return prisma.$transaction(async (tx) => {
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

export async function decideChangeRequest(
  user: AuthenticatedUser,
  requestId: string,
  input: unknown,
  meta: AuditRequestMeta
): Promise<ChangeRequestDto> {
  assertHasRole(user, ADMIN_ROLES);
  const request = await prisma.changeRequest.findUnique({
    where: { id: requestId },
    select: { projectId: true, raisedById: true },
  });
  if (!request) throw new ApiError(404, "not_found", "Change request not found.");
  await assertProjectAccess(user, request.projectId, ADMIN_ROLES);
  if (request.raisedById === user.id) throw new AuthorizationError("You cannot decide your own change request.");
  const id = idSchema.parse(requestId);
  const data = requestDecisionSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "change_request" WHERE id = ${id} FOR NO KEY UPDATE`;
    if (await tx.changeRequestDecision.findUnique({ where: { requestId: id }, select: { requestId: true } })) {
      throw new ApiError(409, "conflict", "This change request has already been decided.");
    }
    await tx.changeRequestDecision.create({ data: { ...data, requestId: id, byId: user.id } });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "change_request",
      entityId: id,
      action: "review",
      before: { status: "PENDING" },
      after: { status: data.decision, note: data.note },
      ...meta,
    });
    return toChangeRequestDto(await tx.changeRequest.findUniqueOrThrow({ where: { id }, include: requestDetails }));
  });
}
