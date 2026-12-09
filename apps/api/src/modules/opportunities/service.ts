import type { FeasibilityRound, Opportunity, Prisma } from "@prisma/client";
import {
  askFeasibilitySchema, createOpportunitySchema, decodeCursor, opportunityListQuerySchema,
  respondToFeasibilitySchema, updateOpportunitySchema, type FeasibilityRoundDto, type OpportunityDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { pageInfo, plainSearch } from "@/lib/pagination";
import type { AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { lockOpportunity, opportunityScope } from "./access";
import { auditWorkflow, notifyHandoff, requireTransition, setOpportunityStatus, type WorkflowActor } from "./workflow";

export function toOpportunity(row: Opportunity): OpportunityDto {
  return {
    ...row,
    targetValue: row.targetValue?.toString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toRound(row: FeasibilityRound): FeasibilityRoundDto {
  return {
    ...row,
    feasibleTarget: row.feasibleTarget?.toString() ?? null,
    budgetEstimate: row.budgetEstimate?.toFixed(2) ?? null,
    createdAt: row.createdAt.toISOString(),
    respondedAt: row.respondedAt?.toISOString() ?? null,
  };
}

export async function listOpportunities(user: AuthenticatedUser, query: unknown, partnerId?: string) {
  const scope = opportunityScope(user);
  const filters = opportunityListQuerySchema.parse(query);
  if (partnerId && filters.partnerId && partnerId !== filters.partnerId) {
    throw new ProjectInputError("Use the same donor in the path and filter.", "partnerId");
  }
  const offset = decodeCursor(filters.cursor);
  if (offset === null) throw new ProjectInputError("That page cursor is not valid. Start again from the first page.", "cursor");
  const page = { limit: filters.limit, offset, q: filters.q };
  const search = filters.q ? { contains: plainSearch(filters.q), mode: "insensitive" as const } : undefined;
  const where: Prisma.OpportunityWhereInput = {
    ...scope, partnerId: partnerId ?? filters.partnerId, status: filters.status,
    ...(search ? { AND: [{ OR: [{ title: search }, { region: search }, { partner: { name: search } }] }] } : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.opportunity.findMany({
      where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: offset, take: filters.limit,
      include: { partner: { select: { id: true, name: true } } },
    }),
    prisma.opportunity.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return {
    opportunities: rows.map(({ partner, ...row }) => ({ ...toOpportunity(row), partner })),
    page: pageInfo(page, total, rows.length),
  };
}

export async function getOpportunity(user: AuthenticatedUser, id: string) {
  const row = await prisma.opportunity.findFirst({
    where: { id, ...opportunityScope(user) },
    include: { partner: { select: { id: true, name: true } }, proposal: { select: { id: true } } },
  });
  if (!row) throw new ApiError(404, "not_found", "Opportunity not found.");
  const { partner, proposal, ...opportunity } = row;
  return { ...toOpportunity(opportunity), partner, proposalId: proposal?.id ?? null };
}

async function checkRequirementLinks(
  tx: Prisma.TransactionClient, fields: { partnerId?: string; programTemplateId?: string | null }
): Promise<void> {
  if (fields.partnerId && !await tx.partner.findUnique({ where: { id: fields.partnerId }, select: { id: true } })) {
    throw new ProjectInputError("Choose an existing donor.", "partnerId");
  }
  if (fields.programTemplateId && !await tx.programTemplate.findFirst({
    where: { id: fields.programTemplateId, archivedAt: null }, select: { id: true },
  })) {
    throw new ProjectInputError("Choose an active programme template.", "programTemplateId");
  }
}

export async function createOpportunity(actor: WorkflowActor, input: unknown): Promise<OpportunityDto> {
  const data = createOpportunitySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await checkRequirementLinks(tx, data);
    const row = await tx.opportunity.create({ data: { ...data, ownerId: actor.user.id } });
    const dto = toOpportunity(row);
    await auditWorkflow(tx, actor, "opportunity", row.id, "create", { ...dto });
    return dto;
  });
}

export async function updateOpportunity(actor: WorkflowActor, id: string, input: unknown): Promise<OpportunityDto> {
  const data = updateOpportunitySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const row = await lockOpportunity(tx, id, actor.user);
    if (row.status !== "REQUIREMENT") {
      throw new ApiError(409, "conflict", "The original requirement is locked once feasibility has started.");
    }
    await checkRequirementLinks(tx, data);
    const dto = toOpportunity(await tx.opportunity.update({ where: { id }, data }));
    await auditWorkflow(tx, actor, "opportunity", id, "change", { ...dto }, { ...toOpportunity(row) });
    return dto;
  });
}

export async function deleteOpportunity(actor: WorkflowActor, id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const row = await lockOpportunity(tx, id, actor.user);
    const links = await tx.opportunity.findUniqueOrThrow({
      where: { id }, select: { proposal: { select: { id: true } }, _count: { select: { feasibilityRounds: true, interactions: true } } },
    });
    if (row.status !== "REQUIREMENT" || links.proposal || links._count.feasibilityRounds || links._count.interactions) {
      throw new ApiError(409, "conflict", "An opportunity with workflow history cannot be deleted.");
    }
    await tx.opportunity.delete({ where: { id } });
    await auditWorkflow(tx, actor, "opportunity", id, "remove", {}, { ...toOpportunity(row) });
  });
}

export async function listRounds(user: AuthenticatedUser, opportunityId: string): Promise<FeasibilityRoundDto[]> {
  const rows = await prisma.feasibilityRound.findMany({
    where: {
      opportunityId, opportunity: opportunityScope(user),
      ...(user.role === "ops" ? { assignedToId: user.id } : {}),
    },
    orderBy: { round: "desc" },
  });
  return rows.map(toRound);
}

export async function askFeasibility(actor: WorkflowActor, id: string, input: unknown): Promise<FeasibilityRoundDto> {
  const data = askFeasibilitySchema.parse(input);
  const dto = await prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, id, actor.user);
    if (opportunity.status !== "FEASIBILITY") requireTransition(opportunity, "FEASIBILITY");
    const assignee = await tx.user.findFirst({
      where: { id: data.assignedToId, role: "ops", disabledAt: null }, select: { id: true },
    });
    if (!assignee) throw new ProjectInputError("Choose an active Operations user.", "assignedToId");
    const previous = await tx.feasibilityRound.findFirst({ where: { opportunityId: id }, orderBy: { round: "desc" } });
    const round = await tx.feasibilityRound.create({
      data: { ...data, opportunityId: id, round: (previous?.round ?? 0) + 1, askedById: actor.user.id },
    });
    const result = toRound(round);
    await auditWorkflow(tx, actor, "feasibility_round", round.id, "ask", { ...result });
    if (opportunity.status !== "FEASIBILITY") await setOpportunityStatus(tx, actor, opportunity, "FEASIBILITY");
    return result;
  });
  await notifyHandoff("feasibility_asked", dto.id, id, [dto.assignedToId]);
  return dto;
}

export async function respondToFeasibility(
  actor: WorkflowActor, opportunityId: string, roundId: string, input: unknown
): Promise<FeasibilityRoundDto> {
  const data = respondToFeasibilitySchema.parse(input);
  const dto = await prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, opportunityId, actor.user);
    const round = await tx.feasibilityRound.findFirst({ where: { opportunityId }, orderBy: { round: "desc" } });
    if (round?.id !== roundId || round.assignedToId !== actor.user.id) {
      throw new ApiError(409, "conflict", "This feasibility round has been superseded.");
    }
    if (round.respondedAt) throw new ApiError(409, "conflict", "This feasibility round already has a response.");
    requireTransition(opportunity, "NEGOTIATION");
    const updated = await tx.feasibilityRound.update({
      where: { id: round.id },
      data: { ...data, respondedAt: new Date(), respondedById: actor.user.id },
    });
    const result = toRound(updated);
    await auditWorkflow(tx, actor, "feasibility_round", roundId, "respond", { ...result }, { ...toRound(round) });
    await setOpportunityStatus(tx, actor, opportunity, "NEGOTIATION");
    return result;
  });
  await notifyHandoff("feasibility_answered", dto.id, opportunityId, [dto.askedById]);
  return dto;
}
