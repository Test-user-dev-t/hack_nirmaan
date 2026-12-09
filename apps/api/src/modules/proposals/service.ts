import { Prisma, type DonorDecision, type Proposal, type ProposalVersion } from "@prisma/client";
import {
  proposalVersionSchema,
  toDateOnly, type DonorDecisionDto, type ProposalDto, type ProposalVersionDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { lockOpportunity, opportunityScope } from "@/modules/opportunities/access";
import {
  auditWorkflow, notifyHandoff, requireTransition, setOpportunityStatus, type WorkflowActor,
} from "@/modules/opportunities/workflow";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { checkDecisionEvidence } from "./evidence";
import { decisionInputSchema, sendVersionSchema } from "./inputs";

type ProposalContent = Omit<ProposalVersionDto, "id" | "proposalId" | "versionNo" |
  "createdById" | "createdAt" | "sentToDonorAt" | "sentById">;

function toProposal(proposal: Proposal): ProposalDto {
  return { ...proposal, createdAt: proposal.createdAt.toISOString() };
}

export function toVersion(row: ProposalVersion): ProposalVersionDto {
  const { objectives, milestones, lineItems, budget, cashflow, timeline, cadence, needAssessment } = row;
  const content = proposalVersionSchema.parse({
    objectives, milestones, lineItems, budget: budget.toFixed(2), cashflow, timeline, cadence, needAssessment,
  });
  return {
    ...row, ...content, createdAt: row.createdAt.toISOString(), sentToDonorAt: row.sentToDonorAt?.toISOString() ?? null,
  };
}

function toDecision(row: DonorDecision): DonorDecisionDto {
  return { ...row, decidedOn: toDateOnly(row.decidedOn), createdAt: row.createdAt.toISOString() };
}

async function versionSource(db: Pick<Prisma.TransactionClient, "auditLog">, id: string) {
  const audit = await db.auditLog.findFirst({
    where: { entityType: "proposal_version", entityId: id, action: "create" }, select: { afterJson: true },
  });
  const recorded = audit?.afterJson;
  return recorded && typeof recorded === "object" && !Array.isArray(recorded) ? recorded : undefined;
}

async function latestAnsweredRound(tx: Prisma.TransactionClient, opportunityId: string) {
  const latest = await tx.feasibilityRound.findFirst({ where: { opportunityId }, orderBy: { round: "desc" } });
  if (!latest?.respondedAt) throw new ApiError(409, "conflict", "Wait for the latest feasibility response.");
  return { ...latest, respondedAt: latest.respondedAt };
}

function checkProposalPlan(content: ProposalContent): void {
  const budget = new Prisma.Decimal(content.budget);
  if (!budget.gt(0)) throw new ProjectInputError("Proposal budget must be more than zero.", "budget");
  const planned = content.lineItems.reduce((sum, item) => sum.add(item.budgetAmount), new Prisma.Decimal(0));
  if (planned.gt(budget)) throw new ProjectInputError("Line item budgets exceed the proposal budget.", "lineItems");
  const instalments = content.cashflow.reduce((sum, item) => sum.add(item.amount), new Prisma.Decimal(0));
  if (instalments.gt(budget) || content.cashflow.some(({ amount }) => !new Prisma.Decimal(amount).gt(0))) {
    throw new ProjectInputError("Instalments must be positive and fit within the proposal budget.", "cashflow");
  }

  const { startDate, endDate } = content.timeline;
  if (content.milestones.some(({ targetDate }) => targetDate < startDate || targetDate > endDate)) {
    throw new ProjectInputError("Milestone dates must fall within the project timeline.", "milestones");
  }
  if (content.lineItems.some((item) => item.startDate < startDate || item.dueDate > endDate)) {
    throw new ProjectInputError("Line item dates must fall within the project timeline.", "lineItems");
  }
}

async function checkLineItemOwners(tx: Prisma.TransactionClient, content: ProposalContent): Promise<void> {
  const ids = new Set(content.lineItems.flatMap((item) => item.ownerId ? [item.ownerId] : []));
  const count = await tx.user.count({ where: { id: { in: [...ids] }, role: "ops", disabledAt: null } });
  if (count !== ids.size) throw new ProjectInputError("Line item owners must be active Operations users.", "lineItems");
}

export async function appendProposalVersion(
  actor: WorkflowActor, opportunityId: string, input: unknown, proposalId?: string
) {
  const content = proposalVersionSchema.parse(input);
  checkProposalPlan(content);
  return prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId, actor.user);
    requireTransition(opportunity, "PROPOSAL_SENT");
    const round = await latestAnsweredRound(tx, opportunityId);
    await checkLineItemOwners(tx, content);

    let proposal = await tx.proposal.findUnique({ where: { opportunityId } });
    if (proposalId && proposal?.id !== proposalId) throw new ApiError(404, "not_found", "Proposal not found.");
    if (!proposalId && proposal) {
      throw new ApiError(409, "conflict", "This opportunity already has a proposal. Add a version to that proposal.");
    }
    if (!proposal) {
      proposal = await tx.proposal.create({ data: { opportunityId, createdById: actor.user.id } });
      await auditWorkflow(tx, actor, "proposal", proposal.id, "create", { ...toProposal(proposal) });
    }

    const previous = await tx.proposalVersion.findFirst({
      where: { proposalId: proposal.id }, orderBy: { versionNo: "desc" }, select: { versionNo: true },
    });
    const row = await tx.proposalVersion.create({
      data: {
        ...content, proposalId: proposal.id, versionNo: (previous?.versionNo ?? 0) + 1,
        createdById: actor.user.id, createdAt: new Date(),
      },
    });
    const version = toVersion(row);
    const donor = await tx.partner.findUniqueOrThrow({ where: { id: opportunity.partnerId }, select: { name: true } });
    await auditWorkflow(tx, actor, "proposal_version", version.id, "create", {
      ...version, feasibilityRoundId: round.id, feasibilityRound: round.round,
      documentTitle: opportunity.title, donorName: donor.name,
    });
    return { proposal: toProposal(proposal), version };
  });
}

export async function getProposal(user: AuthenticatedUser, id: string) {
  const proposal = await prisma.proposal.findFirst({
    where: { id, opportunity: opportunityScope(user) },
    include: { versions: { orderBy: { versionNo: "desc" } } },
  });
  if (!proposal) throw new ApiError(404, "not_found", "Proposal not found.");
  const { versions, ...record } = proposal;
  const decisions = await prisma.donorDecision.findMany({
    where: { subjectType: "PROPOSAL", subjectId: { in: versions.map((version) => version.id) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return { proposal: toProposal(record), versions: versions.map(toVersion), decisions: decisions.map(toDecision) };
}

export async function getExportVersion(user: AuthenticatedUser, proposalId: string, versionId?: string) {
  const row = await prisma.proposalVersion.findFirst({
    where: { id: versionId, proposalId, proposal: { opportunity: opportunityScope(user) } },
    orderBy: { versionNo: "desc" },
    include: { proposal: { include: { opportunity: { include: { partner: { select: { name: true } } } } } } },
  });
  if (!row) throw new ApiError(404, "not_found", "Proposal version not found.");
  const { proposal, ...version } = row;
  const source = await versionSource(prisma, version.id);
  return {
    title: typeof source?.documentTitle === "string" ? source.documentTitle : proposal.opportunity.title,
    donor: typeof source?.donorName === "string" ? source.donorName : proposal.opportunity.partner.name,
    version: toVersion(version),
  };
}

export async function sendProposal(actor: WorkflowActor, opportunityId: string, proposalId: string, input: unknown) {
  const data = sendVersionSchema.parse(input);
  const version = await prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId, actor.user);
    requireTransition(opportunity, "PROPOSAL_SENT");
    const original = await tx.proposalVersion.findFirst({ where: { id: data.versionId, proposalId } });
    if (!original) throw new ApiError(404, "not_found", "Proposal version not found.");
    if (original.sentToDonorAt || await tx.proposalVersion.count({ where: { proposalId, sentToDonorAt: { not: null } } })) {
      throw new ApiError(409, "conflict", "This proposal has already been sent.");
    }
    const round = await latestAnsweredRound(tx, opportunityId);
    const source = await versionSource(tx, original.id);
    const roundId = source?.feasibilityRoundId;
    if (roundId ? round.id !== roundId : original.createdAt < round.respondedAt) {
      throw new ApiError(409, "conflict", "Add a proposal version based on the latest feasibility response before sending.");
    }
    if (today(data.sentToDonorAt) < today(original.createdAt) || data.sentToDonorAt > new Date()) {
      throw new ProjectInputError("Choose a sent date between creation and now.", "sentToDonorAt");
    }

    const row = await tx.proposalVersion.update({
      where: { id: original.id }, data: { sentToDonorAt: data.sentToDonorAt, sentById: actor.user.id },
    });
    const result = toVersion(row);
    await auditWorkflow(tx, actor, "proposal_version", row.id, "send",
      { sentToDonorAt: result.sentToDonorAt, sentById: result.sentById },
      { sentToDonorAt: null, sentById: null });
    await setOpportunityStatus(tx, actor, opportunity, "PROPOSAL_SENT");
    return result;
  });
  await notifyHandoff("proposal_sent", version.id, opportunityId);
  return version;
}

export async function recordDecision(actor: WorkflowActor, opportunityId: string, proposalId: string, input: unknown) {
  const { versionId, ...data } = decisionInputSchema.parse(input);
  const decision = await prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId, actor.user);
    const next = data.outcome === "APPROVED" ? "APPROVED" : "DECLINED";
    requireTransition(opportunity, next);
    const version = await tx.proposalVersion.findFirst({
      where: { id: versionId, proposalId, sentToDonorAt: { not: null } }, orderBy: { versionNo: "desc" },
    });
    if (!version?.sentToDonorAt) throw new ApiError(404, "not_found", "Sent proposal version not found.");
    if (data.decidedOn < today(version.sentToDonorAt) || data.decidedOn > today()) {
      throw new ProjectInputError("Choose a decision date between the sent date and today.", "decidedOn");
    }
    await checkDecisionEvidence(actor.user, proposalId, data.evidenceBlobKey);
    const row = await tx.donorDecision.create({
      data: { ...data, subjectType: "PROPOSAL", subjectId: version.id, recordedById: actor.user.id },
    });
    const result = toDecision(row);
    await auditWorkflow(tx, actor, "donor_decision", row.id, "record", { ...result });
    await setOpportunityStatus(tx, actor, opportunity, next);
    return result;
  }, { timeout: 15000 });
  await notifyHandoff("donor_decision", decision.id, opportunityId);
  return decision;
}

export async function decisionEvidence(user: AuthenticatedUser, proposalId: string, decisionId: string): Promise<string> {
  const decision = await prisma.donorDecision.findFirst({
    where: { id: decisionId, subjectType: "PROPOSAL" }, select: { subjectId: true, evidenceBlobKey: true },
  });
  if (!decision?.evidenceBlobKey || !await prisma.proposalVersion.count({
    where: { id: decision.subjectId, proposalId, proposal: { opportunity: opportunityScope(user) } },
  })) {
    throw new ApiError(404, "not_found", "Donor decision evidence not found.");
  }
  return decision.evidenceBlobKey;
}
