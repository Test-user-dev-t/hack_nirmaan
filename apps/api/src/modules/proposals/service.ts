import { Prisma, type DonorDecision, type Opportunity, type ProposalVersion } from "@prisma/client";
import {
  createProposalVersionSchema, markProposalSentSchema, parseDateOnly, proposalExportQuerySchema,
  recordProposalDonorDecisionSchema, toDateOnly, type DonorDecisionDto, type ProposalDto, type ProposalVersionDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { assertOwner, lockOpportunity, readOpportunity } from "@/modules/opportunities/access";
import { auditPipeline } from "@/modules/opportunities/audit";
import { requireStage } from "@/modules/opportunities/service";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { renderProposal, type ProposalExport } from "./export";

export function toProposalVersion(row: ProposalVersion): ProposalVersionDto {
  const content = createProposalVersionSchema.parse({
    needAssessment: row.needAssessment,
    objectives: row.objectives,
    targetValue: row.targetValue.toString(),
    unit: row.unit,
    milestones: row.milestones,
    lineItems: row.lineItems,
    budget: row.budget.toFixed(2),
    cashflow: row.cashflow,
    timeline: row.timeline,
    cadence: row.cadence,
  });
  return {
    ...content,
    id: row.id,
    proposalId: row.proposalId,
    versionNo: row.versionNo,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    sentToDonorAt: row.sentToDonorAt?.toISOString() ?? null,
    sentById: row.sentById,
  };
}

function toDonorDecision(row: DonorDecision): DonorDecisionDto {
  return { ...row, decidedOn: toDateOnly(row.decidedOn), createdAt: row.createdAt.toISOString() };
}

async function findProposal(id: string) {
  const proposal = await prisma.proposal.findUnique({ where: { id } });
  if (!proposal) throw new ApiError(404, "not_found", "Proposal not found.");
  return proposal;
}

export async function readProposal(user: AuthenticatedUser, id: string) {
  const proposal = await findProposal(id);
  const opportunity = await readOpportunity(user, proposal.opportunityId);
  return { proposal, opportunity };
}

export async function authorizeProposalOwner(user: AuthenticatedUser, id: string) {
  assertOwner(user, (await readProposal(user, id)).opportunity);
}

export async function getProposal(id: string): Promise<{ proposal: ProposalDto; donorDecisions: DonorDecisionDto[] }> {
  const proposal = await findProposal(id);
  const versions = await prisma.proposalVersion.findMany({ where: { proposalId: id }, orderBy: { versionNo: "desc" } });
  const decisions = await prisma.donorDecision.findMany({
    where: { subjectType: "PROPOSAL", subjectId: { in: versions.map((version) => version.id) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return {
    proposal: { ...proposal, createdAt: proposal.createdAt.toISOString(), versions: versions.map(toProposalVersion) },
    donorDecisions: decisions.map(toDonorDecision),
  };
}

export async function latestSentVersion(tx: Prisma.TransactionClient, opportunityId: string) {
  return tx.proposalVersion.findFirst({
    where: { proposal: { opportunityId }, sentToDonorAt: { not: null } },
    orderBy: { versionNo: "desc" },
  });
}

export async function decisionForVersion(tx: Prisma.TransactionClient, versionId: string) {
  return tx.donorDecision.findFirst({
    where: { subjectType: "PROPOSAL", subjectId: versionId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function proposalOpsOwners(tx: Prisma.TransactionClient, lineItems: ProposalVersionDto["lineItems"]): Promise<string[]> {
  const ids = [...new Set(lineItems.flatMap((item) => item.ownerId ? [item.ownerId] : []))];
  if (ids.length === 0) return [];
  const count = await tx.user.count({ where: { id: { in: ids }, role: "ops", disabledAt: null } });
  if (count !== ids.length) throw new ProjectInputError("Each line item owner must be an active Operations user.", "lineItems");
  return ids;
}

async function latestCompletedRound(tx: Prisma.TransactionClient, opportunityId: string) {
  const round = await tx.feasibilityRound.findFirst({
    where: { opportunityId },
    orderBy: { round: "desc" },
    select: { id: true, respondedAt: true },
  });
  if (!round?.respondedAt) {
    throw new ApiError(409, "conflict", "Complete the current feasibility round before preparing a proposal.");
  }
  return { id: round.id, respondedAt: round.respondedAt };
}

async function addVersion(
  tx: Prisma.TransactionClient, user: AuthenticatedUser, opportunity: Opportunity, body: unknown, meta: AuditRequestMeta,
  proposalId?: string
): Promise<ProposalVersionDto> {
  assertOwner(user, opportunity);
  requireStage(opportunity, ["NEGOTIATION", "PROPOSAL_SENT", "DECLINED"], "Complete a feasibility round before preparing a proposal.");
  const content = createProposalVersionSchema.parse(body);
  const round = await latestCompletedRound(tx, opportunity.id);
  await proposalOpsOwners(tx, content.lineItems);

  const budget = new Prisma.Decimal(content.budget);
  const lineItemTotal = content.lineItems.reduce((sum, item) => sum.plus(item.budgetAmount), new Prisma.Decimal(0));
  const cashflowTotal = content.cashflow.reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0));
  if (lineItemTotal.gt(budget)) throw new ProjectInputError("The line item budgets exceed the proposal budget.", "lineItems");
  if (cashflowTotal.gt(budget)) throw new ProjectInputError("The cash flow schedule exceeds the proposal budget.", "cashflow");

  if (!proposalId) {
    const existing = await tx.proposal.findUnique({ where: { opportunityId: opportunity.id } });
    if (existing) throw new ApiError(409, "conflict", "This opportunity already has a proposal. Add a version to it.");
    const proposal = await tx.proposal.create({ data: { opportunityId: opportunity.id } });
    proposalId = proposal.id;
    await auditPipeline(tx, user, meta, {
      entityType: "proposal", entityId: proposalId, action: "create", after: { opportunityId: opportunity.id },
    });
  }
  const previous = await tx.proposalVersion.findFirst({ where: { proposalId }, orderBy: { versionNo: "desc" } });
  const version = toProposalVersion(await tx.proposalVersion.create({
    data: { ...content, proposalId, versionNo: (previous?.versionNo ?? 0) + 1, createdById: user.id, createdAt: new Date() },
  }));
  await auditPipeline(tx, user, meta, {
    entityType: "proposal_version", entityId: version.id, action: "create", after: { ...version, feasibilityRoundId: round.id },
  });
  return version;
}

export function createProposal(user: AuthenticatedUser, opportunityId: string, body: unknown, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => addVersion(tx, user, await lockOpportunity(tx, opportunityId), body, meta));
}

export async function createProposalVersion(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  const { opportunityId } = await findProposal(id);
  return prisma.$transaction(async (tx) => addVersion(tx, user, await lockOpportunity(tx, opportunityId), body, meta, id));
}

export async function exportProposal(opportunity: Opportunity, id: string, query: unknown): Promise<ProposalExport> {
  const { format, versionId } = proposalExportQuerySchema.parse(query);
  const version = await prisma.proposalVersion.findFirst({
    where: { proposalId: id, id: versionId },
    orderBy: { versionNo: "desc" },
  });
  if (!version) throw new ApiError(404, "not_found", "Proposal version not found.");
  const partner = await prisma.partner.findUniqueOrThrow({ where: { id: opportunity.partnerId }, select: { name: true } });
  return renderProposal(opportunity.title, partner.name, toProposalVersion(version), format);
}

export async function markProposalSent(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  const { opportunityId } = await findProposal(id);
  return prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId);
    assertOwner(user, opportunity);
    requireStage(opportunity, ["NEGOTIATION", "DECLINED", "PROPOSAL_SENT"], "A proposal cannot be sent at this stage.");
    const data = markProposalSentSchema.parse(body);
    const latest = await tx.proposalVersion.findFirst({ where: { proposalId: id }, orderBy: { versionNo: "desc" } });
    if (!latest || latest.id !== data.versionId || latest.sentToDonorAt) {
      throw new ApiError(409, "conflict", "Only the newest unsent proposal version can be marked sent.");
    }
    const round = await latestCompletedRound(tx, opportunityId);
    const creation = await tx.auditLog.findFirst({
      where: { entityType: "proposal_version", entityId: latest.id, action: "create" },
      select: { afterJson: true },
    });
    const payload = creation?.afterJson;
    // Seeded versions predate the API's feasibility reference in the creation audit.
    const sourceRound = payload && typeof payload === "object" && "feasibilityRoundId" in payload
      ? payload.feasibilityRoundId : null;
    if (sourceRound ? sourceRound !== round.id : latest.createdAt < round.respondedAt) {
      throw new ApiError(409, "conflict", "Add a proposal version based on the latest feasibility response before sending.");
    }
    const previousSent = await latestSentVersion(tx, opportunityId);
    const sentAt = new Date(data.sentToDonorAt);
    if (previousSent?.sentToDonorAt && sentAt < previousSent.sentToDonorAt) {
      throw new ProjectInputError("The sent date cannot be before the previous version was sent.", "sentToDonorAt");
    }
    const sent = toProposalVersion(await tx.proposalVersion.update({
      where: { id: latest.id }, data: { sentToDonorAt: sentAt, sentById: user.id },
    }));
    await tx.opportunity.update({ where: { id: opportunityId }, data: { status: "PROPOSAL_SENT" } });
    await auditPipeline(tx, user, meta,
      {
        entityType: "proposal_version", entityId: sent.id, action: "issue",
        before: { sentToDonorAt: null, sentById: null },
        after: { sentToDonorAt: sent.sentToDonorAt, sentById: sent.sentById },
      },
      {
        entityType: "opportunity", entityId: opportunityId, action: "change",
        before: { status: opportunity.status }, after: { status: "PROPOSAL_SENT" },
      },
    );
    return sent;
  });
}

export async function recordProposalDecision(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  const { opportunityId } = await findProposal(id);
  return prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId);
    assertOwner(user, opportunity);
    requireStage(opportunity, ["PROPOSAL_SENT"], "Send the proposal before recording a donor decision.");
    const { versionId, decidedOn, ...decision } = recordProposalDonorDecisionSchema.parse(body);
    const version = await latestSentVersion(tx, opportunityId);
    if (!version?.sentToDonorAt || version.id !== versionId || await decisionForVersion(tx, versionId)) {
      throw new ApiError(409, "conflict", "Record a decision against the current sent version, which must be awaiting a decision.");
    }
    if (decidedOn < toDateOnly(today(version.sentToDonorAt))) {
      throw new ProjectInputError("The decision date cannot be before the proposal was sent.", "decidedOn");
    }
    const attachment = await tx.uploadedPhoto.findUnique({
      where: { blobName: decision.evidenceBlobKey }, select: { uploadedById: true },
    });
    if (attachment?.uploadedById !== user.id) {
      throw new ProjectInputError("Choose a confirmed evidence upload from your account.", "evidenceBlobKey");
    }
    const saved = toDonorDecision(await tx.donorDecision.create({
      data: {
        ...decision, subjectType: "PROPOSAL", subjectId: version.id, decidedOn: parseDateOnly(decidedOn), recordedById: user.id,
      },
    }));
    const status = saved.decision === "APPROVED" ? "APPROVED" : "DECLINED";
    await tx.opportunity.update({ where: { id: opportunityId }, data: { status } });
    await auditPipeline(tx, user, meta,
      { entityType: "donor_decision", entityId: saved.id, action: "create", after: { ...saved } },
      { entityType: "opportunity", entityId: opportunityId, action: "change", before: { status: opportunity.status }, after: { status } },
    );
    return saved;
  });
}
