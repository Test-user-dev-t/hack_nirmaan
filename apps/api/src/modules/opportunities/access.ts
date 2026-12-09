import type { Opportunity, Prisma } from "@prisma/client";
import { ROLES, emptyInputSchema, idParamsSchema, type Role } from "@nirman/shared";
import type { RequestHandler } from "express";
import { ApiError } from "@/http/errors";
import { currentUser } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";

export const partnershipOnly = ["partnership"] as const;
type Resource = "opportunity" | "feasibility" | "proposal";

export function opportunityScope(user: AuthenticatedUser): Prisma.OpportunityWhereInput {
  assertHasRole(user, ROLES);
  if (user.role === "admin") return {};
  const anchor = user.role === "partnership"
    ? { ownerId: user.id }
    : { feasibilityRounds: { some: { assignedToId: user.id } } };
  return {
    ...anchor,
    OR: [{ convertedProjectId: null }, { convertedProject: staffProjectFilter(user) }],
  };
}

export function requirePipelineRole(roles: readonly Role[]): RequestHandler {
  return (_req, res, next) => {
    assertHasRole(currentUser(res), roles);
    next();
  };
}

/** Check access using the route's record before validating the rest of the request. */
export function requirePipelineAccess(resource: Resource, roles: readonly Role[] = ROLES): RequestHandler<{ id: string }> {
  return async (req, res, next) => {
    const user = currentUser(res);
    assertHasRole(user, roles);
    const scope = opportunityScope(user);
    const id = req.params.id.trim();
    const record = await findResource(resource, id, user, scope);
    if (!record) throw new ApiError(404, "not_found", "This pipeline record was not found.");
    idParamsSchema.parse({ id: req.params.id });
    res.locals.opportunityId = record.opportunityId;
    next();
  };
}

async function findResource(
  resource: Resource, id: string, user: AuthenticatedUser, scope: Prisma.OpportunityWhereInput
): Promise<{ opportunityId: string } | null> {
  switch (resource) {
    case "opportunity": {
      const row = await prisma.opportunity.findFirst({ where: { id, ...scope }, select: { id: true } });
      return row && { opportunityId: row.id };
    }
    case "feasibility":
      return prisma.feasibilityRound.findFirst({
        where: { id, assignedToId: user.id, opportunity: scope },
        select: { opportunityId: true },
      });
    case "proposal":
      return prisma.proposal.findFirst({ where: { id, opportunity: scope }, select: { opportunityId: true } });
  }
}

/** All pipeline writers lock the same opportunity before evaluating the current state. */
export async function lockOpportunity(
  tx: Prisma.TransactionClient, id: string, user: AuthenticatedUser
): Promise<Opportunity> {
  await tx.$queryRaw`SELECT "id" FROM "opportunity" WHERE "id" = ${id} FOR UPDATE`;
  const row = await tx.opportunity.findFirst({ where: { id, ...opportunityScope(user) } });
  if (!row) throw new ApiError(404, "not_found", "Opportunity not found.");
  return row;
}

/** Routes without a body or query reject unexpected input in those positions. */
export const noBody: RequestHandler = (req, _res, next) => {
  if (req.get("transfer-encoding") || Number(req.get("content-length")) > 0) {
    throw new ApiError(400, "bad_request", "This route takes no request body.");
  }
  next();
};

export const noQuery: RequestHandler = (req, _res, next) => {
  emptyInputSchema.parse(req.query);
  next();
};
