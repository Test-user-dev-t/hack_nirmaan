import type { Opportunity, Prisma } from "@prisma/client";
import { canTransitionOpportunity, type OpportunityStatus } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import type { AuthenticatedUser } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { notifySafely } from "@/modules/notifications/service";

type WorkflowEntity = "opportunity" | "feasibility_round" | "proposal" | "proposal_version" | "donor_decision";
type WorkflowAction = "create" | "change" | "remove" | "ask" | "respond" | "send" | "record" | "convert";
export interface WorkflowActor {
  user: AuthenticatedUser;
  meta: AuditRequestMeta;
}

export async function auditWorkflow(
  tx: Prisma.TransactionClient, actor: WorkflowActor, entityType: WorkflowEntity, entityId: string,
  action: WorkflowAction, after: Prisma.InputJsonObject, before?: Prisma.InputJsonObject
): Promise<void> {
  await tx.auditLog.create({
    data: { actorId: actor.user.id, ...actor.meta, entityType, entityId, action, afterJson: after, beforeJson: before },
  });
}

export function requireTransition(opportunity: Opportunity, status: OpportunityStatus): void {
  if (!canTransitionOpportunity(opportunity.status, status)) {
    throw new ApiError(409, "conflict", `Cannot move this opportunity from ${opportunity.status} to ${status}.`);
  }
}

export async function setOpportunityStatus(
  tx: Prisma.TransactionClient, actor: WorkflowActor, opportunity: Opportunity, status: OpportunityStatus,
  convertedProjectId?: string
): Promise<void> {
  requireTransition(opportunity, status);
  await tx.opportunity.update({ where: { id: opportunity.id }, data: { status, convertedProjectId } });
  await auditWorkflow(tx, actor, "opportunity", opportunity.id, convertedProjectId ? "convert" : "change",
    { status, convertedProjectId: convertedProjectId ?? null }, { status: opportunity.status });
}

const messages = {
  feasibility_asked: ["Feasibility requested", "Partnerships asked you to assess a donor requirement."],
  feasibility_answered: ["Feasibility answered", "Operations answered your feasibility request."],
  proposal_sent: ["Proposal sent", "Partnerships recorded that a proposal was sent to the donor."],
  donor_decision: ["Donor decision recorded", "Partnerships recorded the donor's decision on a proposal."],
} as const;

export async function notifyHandoff(
  event: keyof typeof messages, eventId: string, opportunityId: string, userIds?: readonly string[]
): Promise<void> {
  const [title, body] = messages[event];
  await notifySafely((async () => {
    const recipients = userIds ?? (await prisma.feasibilityRound.findMany({
      where: { opportunityId, assignedTo: { role: "ops", disabledAt: null } },
      distinct: ["assignedToId"],
      select: { assignedToId: true },
    })).map((round) => round.assignedToId);
    return {
      userIds: recipients,
      kind: "update_ready_for_review" as const,
      title,
      body,
      url: `/opportunities/${encodeURIComponent(opportunityId)}`,
      dedupeKey: `r1:${event}:${eventId}`,
    };
  })());
}
