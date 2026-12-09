import type { Prisma } from "@prisma/client";
import { TEAM_ROLES, type TeamRole } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";

export const COMMUNICATION_READ_ROLES = ["admin", ...TEAM_ROLES] as const;
export type InteractionAnchors = { projectId?: string | null; opportunityId?: string | null };

export function isTeamRole(role: string): role is TeamRole {
  return TEAM_ROLES.some((team) => team === role);
}

function opportunityScope(user: AuthenticatedUser): Prisma.OpportunityWhereInput {
  if (user.role === "admin") return {};
  if (user.role === "partnership") return { ownerId: user.id };
  return { feasibilityRounds: { some: { assignedToId: user.id } } };
}

export function interactionScope(user: AuthenticatedUser): Prisma.InteractionWhereInput {
  if (user.role === "admin") return {};
  const project = staffProjectFilter(user);
  const opportunity = opportunityScope(user);
  return {
    AND: [
      { OR: [{ projectId: null }, { project }] },
      { OR: [{ opportunityId: null }, { opportunity }] },
      { OR: [{ projectId: { not: null } }, { opportunityId: { not: null } }] },
    ],
  };
}

export async function assertAnchorAccess(user: AuthenticatedUser, anchors: InteractionAnchors): Promise<void> {
  const [project, opportunity] = await Promise.all([
    anchors.projectId == null ? true : prisma.project.count({
      where: { id: anchors.projectId, ...staffProjectFilter(user) },
    }),
    anchors.opportunityId == null ? true : prisma.opportunity.count({
      where: { id: anchors.opportunityId, ...opportunityScope(user) },
    }),
  ]);
  if (!project || !opportunity) throw new ApiError(404, "not_found", "Project or opportunity not found.");
}

export async function findAccessibleInteraction(user: AuthenticatedUser, id: string) {
  const row = await prisma.interaction.findFirst({ where: { id, ...interactionScope(user) } });
  if (!row) throw new ApiError(404, "not_found", "Interaction not found.");
  return row;
}

/** Required readers must currently be able to reach every anchor themselves. */
export async function assertReadersCanAccess(
  tx: Prisma.TransactionClient,
  ids: string[],
  { projectId, opportunityId }: InteractionAnchors,
): Promise<void> {
  if (ids.length === 0) return;
  const count = await tx.user.count({
    where: {
      id: { in: ids },
      disabledAt: null,
      role: { in: [...TEAM_ROLES] },
      ...(projectId ? { projectMemberships: { some: { projectId, role: { not: "VIEWER" } } } } : {}),
      ...(opportunityId ? {
        OR: [
          { role: "partnership", ownedOpportunities: { some: { id: opportunityId } } },
          { role: "ops", feasibilityRoundsAssigned: { some: { opportunityId } } },
        ],
      } : {}),
    },
  });
  if (count !== ids.length) {
    const message = "Every required reader must have access to this interaction.";
    throw new ApiError(400, "invalid_input", message, { acknowledgeUserIds: message });
  }
}

export function pendingAckScope(user: AuthenticatedUser): Prisma.InteractionAckWhereInput {
  return { userId: user.id, acknowledgedAt: null, interaction: interactionScope(user) };
}
