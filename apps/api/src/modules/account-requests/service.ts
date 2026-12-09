import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  ADMIN_ROLES,
  accountRequestQuerySchema,
  createAccountRequestSchema,
  idSchema,
  requestDecisionSchema,
  type AccountRequestDecisionDto,
  type AccountRequestDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, assertProjectInputAccess, AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { assertActiveProjectSite, createPerson } from "@/modules/people/service";
import { requestDecisionBy, requestStatusFilter, toRequestDecisionDto } from "@/modules/requests/service";

export const ACCOUNT_REQUEST_MAKER_ROLES = ["ops"] as const;
const ACCOUNT_REQUEST_READ_ROLES = [...ADMIN_ROLES, ...ACCOUNT_REQUEST_MAKER_ROLES];

const requestDetails = {
  project: { select: { name: true } },
  site: { select: { name: true } },
  requestedBy: requestDecisionBy,
  decision: { include: { by: requestDecisionBy } },
} satisfies Prisma.AccountRequestInclude;

function toAccountRequestDto(row: Prisma.AccountRequestGetPayload<{ include: typeof requestDetails }>): AccountRequestDto {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.project.name,
    siteId: row.siteId,
    siteName: row.site.name,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    reason: row.reason,
    requestedBy: row.requestedBy,
    status: row.decision?.decision ?? "PENDING",
    decision: toRequestDecisionDto(row.decision),
    createdUserId: row.decision?.createdUserId ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAccountRequests(user: AuthenticatedUser, input: unknown): Promise<{ items: AccountRequestDto[] }> {
  assertHasRole(user, ACCOUNT_REQUEST_READ_ROLES);
  const project = staffProjectFilter(user);
  const { status } = accountRequestQuerySchema.parse(input);
  const requests = await prisma.accountRequest.findMany({
    where: {
      project,
      ...(user.role === "ops" ? { requestedById: user.id } : {}),
      ...requestStatusFilter(status),
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: requestDetails,
  });
  return { items: requests.map(toAccountRequestDto) };
}

export async function createAccountRequest(
  user: AuthenticatedUser,
  input: { projectId?: unknown },
  meta: AuditRequestMeta
): Promise<AccountRequestDto> {
  await assertProjectInputAccess(user, input?.projectId, ACCOUNT_REQUEST_MAKER_ROLES);
  const data = createAccountRequestSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await assertActiveProjectSite(tx, data.projectId, data.siteId);
    const row = await tx.accountRequest.create({
      data: { ...data, requestedById: user.id },
      include: requestDetails,
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "account_request",
      entityId: row.id,
      action: "create",
      after: { projectId: row.projectId, siteId: row.siteId, email: row.email, status: "PENDING" },
      ...meta,
    });
    return toAccountRequestDto(row);
  });
}

export async function decideAccountRequest(
  user: AuthenticatedUser,
  requestId: string,
  input: unknown,
  meta: AuditRequestMeta
): Promise<AccountRequestDecisionDto> {
  assertHasRole(user, ADMIN_ROLES);
  const request = await prisma.accountRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new ApiError(404, "not_found", "Account request not found.");
  await assertProjectAccess(user, request.projectId, ADMIN_ROLES);
  if (request.requestedById === user.id) throw new AuthorizationError("You cannot decide your own account request.");
  const id = idSchema.parse(requestId);
  const data = requestDecisionSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    // Only one caller may provision a login for this request.
    await tx.$queryRaw`SELECT id FROM "account_request" WHERE id = ${id} FOR NO KEY UPDATE`;
    if (await tx.accountRequestDecision.findUnique({ where: { requestId: id }, select: { requestId: true } })) {
      throw new ApiError(409, "conflict", "This account request has already been decided.");
    }

    let temporaryPassword: string | undefined;
    let createdUserId: string | null = null;
    if (data.decision === "APPROVED") {
      temporaryPassword = randomBytes(18).toString("base64url");
      const person = await createPerson(user, {
        role: "field",
        name: request.fullName,
        email: request.email,
        password: temporaryPassword,
        projectId: request.projectId,
        siteId: request.siteId,
      }, meta, tx);
      createdUserId = person.id;
    }

    await tx.accountRequestDecision.create({ data: { ...data, requestId: id, byId: user.id, createdUserId } });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "account_request",
      entityId: id,
      action: "review",
      before: { status: "PENDING" },
      after: { status: data.decision, note: data.note, createdUserId },
      ...meta,
    });
    const row = await tx.accountRequest.findUniqueOrThrow({ where: { id }, include: requestDetails });
    return { ...toAccountRequestDto(row), ...(temporaryPassword ? { temporaryPassword } : {}) };
  });
}
