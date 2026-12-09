import type { Prisma } from "@prisma/client";
import { ROLES, TEAM_ROLES, type AuthenticatedUser, type StaffRole } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter } from "@/lib/permissions";

export type InteractionAnchors = { projectId?: string | null; opportunityId?: string | null };
type StaffIdentity = { id: string; role: StaffRole };

function opportunityFilter(user: StaffIdentity): Prisma.OpportunityWhereInput {
  switch (user.role) {
    case "admin": return {};
    case "partnership": return { ownerId: user.id };
    case "ops": return { feasibilityRounds: { some: { assignedToId: user.id } } };
  }
}

export async function assertInteractionAccess(
  user: AuthenticatedUser,
  anchors: InteractionAnchors,
  roles = ROLES as readonly StaffRole[],
): Promise<void> {
  assertHasRole(user, roles);
  const staff = { id: user.id, role: user.role as StaffRole };
  if (anchors.projectId && !await prisma.project.findFirst({
    where: { id: anchors.projectId, ...staffProjectFilter(user) },
    select: { id: true },
  })) throw new ApiError(404, "not_found", "Project not found.");

  if (anchors.opportunityId && !await prisma.opportunity.findFirst({
    where: { id: anchors.opportunityId, ...opportunityFilter(staff) },
    select: { id: true },
  })) throw new ApiError(404, "not_found", "Opportunity not found.");
}

/** Any anchor present on a row must be visible to the reader. */
export function interactionVisibility(user: StaffIdentity): Prisma.InteractionWhereInput {
  if (user.role === "admin") return {};
  return {
    AND: [
      { OR: [{ projectId: null }, { project: { members: { some: { userId: user.id, role: { not: "VIEWER" } } } } }] },
      { OR: [{ opportunityId: null }, { opportunity: opportunityFilter(user) }] },
    ],
  };
}

export async function assertRequiredReaders(
  tx: Prisma.TransactionClient,
  ids: string[],
  { projectId, opportunityId }: InteractionAnchors,
): Promise<void> {
  if (!ids.length) return;

  const staff: Prisma.UserWhereInput = {
    role: { in: [...TEAM_ROLES] },
    ...(projectId ? { projectMemberships: { some: { projectId, role: { not: "VIEWER" } } } } : {}),
    ...(opportunityId ? {
      OR: [
        { role: "partnership", ownedOpportunities: { some: { id: opportunityId } } },
        { role: "ops", feasibilityRoundsAssigned: { some: { opportunityId } } },
      ],
    } : {}),
  };
  const eligible = await tx.user.count({
    where: { id: { in: ids }, disabledAt: null, OR: [{ role: "admin" }, staff] },
  });
  if (eligible !== ids.length) {
    throw new ApiError(400, "invalid_input", "Each required reader must be active staff with access to this interaction.", {
      acknowledgeUserIds: "Choose staff who can view this interaction.",
    });
  }
}

export async function assertActivityLink(tx: Prisma.TransactionClient, projectId: string, id: string): Promise<void> {
  if (!await tx.activity.findFirst({ where: { id, milestone: { projectId } }, select: { id: true } })) {
    throw new ApiError(400, "invalid_input", "Choose an activity on this project.");
  }
}

export async function assertChangeRequestLink(tx: Prisma.TransactionClient, projectId: string, id: string): Promise<void> {
  if (!await tx.changeRequest.findFirst({ where: { id, projectId }, select: { id: true } })) {
    throw new ApiError(400, "invalid_input", "Choose a change request on this project.");
  }
}
