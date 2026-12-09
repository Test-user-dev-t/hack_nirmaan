import type { Opportunity, Prisma } from "@prisma/client";
import type { RequestHandler, Response } from "express";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { currentUser } from "@/http/middleware";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";

export const readRoles = ["partnership", "ops", "admin"] as const;
export const partnershipOnly = ["partnership"] as const;
export const opsOnly = ["ops"] as const;
export const emptyInput = z.strictObject({});

export function opportunityScope(user: AuthenticatedUser): Prisma.OpportunityWhereInput {
  switch (user.role) {
    case "admin":
      return {};
    case "partnership":
      return { ownerId: user.id };
    case "ops":
      return { feasibilityRounds: { some: { requestedFromId: user.id } } };
    default:
      throw new ApiError(403, "forbidden", "You cannot access opportunities.");
  }
}

export function assertOwner(user: AuthenticatedUser, opportunity: Pick<Opportunity, "ownerId">): void {
  if (user.role !== "partnership" || user.id !== opportunity.ownerId) {
    throw new ApiError(403, "forbidden", "Only the opportunity's Partnerships owner can make this change.");
  }
}

export function assertRespondent(user: AuthenticatedUser, round: { requestedFromId: string }): void {
  if (user.role !== "ops" || user.id !== round.requestedFromId) {
    throw new ApiError(403, "forbidden", "Only the assigned Operations user can respond.");
  }
}

export async function readOpportunity(user: AuthenticatedUser, id: string): Promise<Opportunity> {
  const opportunity = await prisma.opportunity.findFirst({ where: { id, ...opportunityScope(user) } });
  if (opportunity) return opportunity;
  if (await prisma.opportunity.count({ where: { id } })) {
    throw new ApiError(403, "forbidden", "You do not have access to this opportunity.");
  }
  throw new ApiError(404, "not_found", "Opportunity not found.");
}

/** Serialize all writes in the pipeline, including operations addressed by child ID. */
export async function lockOpportunity(tx: Prisma.TransactionClient, id: string): Promise<Opportunity> {
  await tx.$queryRaw`SELECT "id" FROM "opportunity" WHERE "id" = ${id} FOR UPDATE`;
  const opportunity = await tx.opportunity.findUnique({ where: { id } });
  if (!opportunity) throw new ApiError(404, "not_found", "Opportunity not found.");
  return opportunity;
}

type IdSchema = z.ZodType<{ id: string }>;

export function resourceAccess(
  schema: IdSchema,
  authorize: (user: AuthenticatedUser, id: string) => Promise<unknown>
): RequestHandler {
  return async (req, res, next) => {
    const { id } = schema.parse(req.params);
    await authorize(currentUser(res), id);
    res.locals.pipelineId = id;
    next();
  };
}

export function pipelineId(res: Response): string {
  return res.locals.pipelineId as string;
}
