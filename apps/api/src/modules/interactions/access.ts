import type { Prisma } from "@prisma/client";
import { ROLES, idSchema, type AuthenticatedUser } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertProjectAccess, staffProjectFilter } from "@/lib/permissions";

export const INTERACTION_WRITER_ROLES = ["partnership", "ops"] as const;

export type InteractionParent =
  | { projectId: string; opportunityId?: never }
  | { opportunityId: string; projectId?: never };

function opportunityFilter(user: AuthenticatedUser): Prisma.OpportunityWhereInput {
  if (user.role === "admin") return {};
  if (user.role === "partnership") return { ownerId: user.id };
  if (user.role === "ops") return { feasibilityRounds: { some: { requestedFromId: user.id } } };
  return { id: { in: [] } };
}

export async function assertInteractionParentAccess(user: AuthenticatedUser, parent: InteractionParent) {
  if (parent.projectId !== undefined) {
    await assertProjectAccess(user, parent.projectId, ROLES);
    const project = await prisma.project.findUnique({ where: { id: parent.projectId }, select: { id: true } });
    if (!project) throw new ApiError(404, "not_found", "Project not found.");
    return;
  }
  const opportunity = await prisma.opportunity.findFirst({
    where: { id: parent.opportunityId, ...opportunityFilter(user) },
    select: { id: true },
  });
  if (!opportunity) {
    if (user.role === "admin") throw new ApiError(404, "not_found", "Opportunity not found.");
    throw new ApiError(403, "forbidden", "You do not have access to this opportunity.");
  }
}

export async function assertInteractionCreateAccess(user: AuthenticatedUser, input: unknown) {
  if (typeof input !== "object" || input === null) return;
  const project = idSchema.safeParse("projectId" in input ? input.projectId : undefined);
  const opportunity = idSchema.safeParse("opportunityId" in input ? input.opportunityId : undefined);
  if (project.success) await assertInteractionParentAccess(user, { projectId: project.data });
  if (opportunity.success) await assertInteractionParentAccess(user, { opportunityId: opportunity.data });
}

export function interactionAccessFilter(user: AuthenticatedUser): Prisma.InteractionWhereInput {
  if (user.role === "admin") return {};
  return {
    OR: [
      { project: staffProjectFilter(user) },
      { opportunity: opportunityFilter(user) },
    ],
  };
}

export async function assertInteractionAccess(user: AuthenticatedUser, id: string) {
  const interaction = await prisma.interaction.findFirst({
    where: { id, ...interactionAccessFilter(user) },
    select: { id: true, attachments: true },
  });
  if (interaction) return interaction;
  if (user.role === "admin") throw new ApiError(404, "not_found", "Interaction not found.");
  throw new ApiError(403, "forbidden", "You do not have access to this interaction.");
}

export async function assertMentionAccess(
  tx: Prisma.TransactionClient,
  parent: InteractionParent,
  ids: string[],
) {
  if (ids.length === 0) return;
  const users = await tx.user.findMany({
    where: { id: { in: ids }, disabledAt: null, role: { in: [...INTERACTION_WRITER_ROLES] } },
    select: { id: true, role: true },
  });
  const eligible = parent.projectId !== undefined
    ? (await tx.projectMember.findMany({
        where: { projectId: parent.projectId, userId: { in: users.map(({ id }) => id) }, role: { not: "VIEWER" } },
        select: { userId: true },
      })).map(({ userId }) => userId)
    : await opportunityMentionIds(tx, parent.opportunityId, users);
  if (new Set(eligible).size !== ids.length) {
    throw new ApiError(400, "invalid_input", "Mention active Partnerships or Operations staff with access to this conversation.");
  }
}

async function opportunityMentionIds(
  tx: Prisma.TransactionClient,
  id: string,
  users: { id: string; role: string }[],
): Promise<string[]> {
  const opportunity = await tx.opportunity.findUniqueOrThrow({
    where: { id },
    select: { ownerId: true, feasibilityRounds: { select: { requestedFromId: true } } },
  });
  const assignees = new Set(opportunity.feasibilityRounds.map(({ requestedFromId }) => requestedFromId));
  return users
    .filter((user) => user.role === "partnership" ? user.id === opportunity.ownerId : assignees.has(user.id))
    .map((user) => user.id);
}
