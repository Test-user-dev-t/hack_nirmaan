import { Prisma, type FeasibilityRound, type Opportunity, type OpportunityStatus } from "@prisma/client";
import {
  askFeasibilitySchema, createOpportunitySchema, opportunityQuerySchema, respondFeasibilitySchema,
  updateOpportunitySchema, type FeasibilityRoundDto, type OpportunityDto,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import type { AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { assertOwner, assertRespondent, lockOpportunity, opportunityScope, readOpportunity } from "./access";
import { auditPipeline } from "./audit";

export function toOpportunity(row: Opportunity): OpportunityDto {
  return {
    ...row,
    targetValue: row.targetValue.toString(),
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

export function requireStage(row: Opportunity, stages: OpportunityStatus[], message: string): void {
  if (!stages.includes(row.status)) throw new ApiError(409, "conflict", message);
}

export async function listOpportunities(user: AuthenticatedUser, query: unknown) {
  const { status, partnerId, ...paging } = opportunityQuerySchema.parse(query);
  const page = parsePage(paging);
  const where: Prisma.OpportunityWhereInput = { ...opportunityScope(user), status, partnerId };
  if (page.q) {
    const search = { contains: plainSearch(page.q), mode: "insensitive" } as const;
    where.OR = [{ title: search }, { region: search }];
  }
  const [rows, total] = await prisma.$transaction([
    prisma.opportunity.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page.offset,
      take: page.limit,
    }),
    prisma.opportunity.count({ where }),
  ]);
  return { opportunities: rows.map(toOpportunity), page: pageInfo(page, total, rows.length) };
}

export async function getOpportunity(user: AuthenticatedUser, opportunity: Opportunity) {
  const [rounds, proposal] = await prisma.$transaction([
    prisma.feasibilityRound.findMany({
      where: {
        opportunityId: opportunity.id,
        ...(user.role === "ops" ? { requestedFromId: user.id } : {}),
      },
      orderBy: { round: "asc" },
    }),
    prisma.proposal.findUnique({ where: { opportunityId: opportunity.id }, select: { id: true } }),
  ]);
  return { opportunity: toOpportunity(opportunity), feasibilityRounds: rounds.map(toRound), proposalId: proposal?.id ?? null };
}

async function checkReferences(tx: Prisma.TransactionClient, data: { partnerId?: string; programTemplateId?: string }) {
  if (data.partnerId && !await tx.partner.findUnique({ where: { id: data.partnerId }, select: { id: true } })) {
    throw new ProjectInputError("Choose an existing donor.", "partnerId");
  }
  if (data.programTemplateId && !await tx.programTemplate.findFirst({
    where: { id: data.programTemplateId, archivedAt: null },
    select: { id: true },
  })) {
    throw new ProjectInputError("Choose an active programme template.", "programTemplateId");
  }
}

export async function createOpportunity(user: AuthenticatedUser, body: unknown, meta: AuditRequestMeta) {
  const data = createOpportunitySchema.parse(body);
  return prisma.$transaction(async (tx) => {
    await checkReferences(tx, data);
    const opportunity = toOpportunity(await tx.opportunity.create({ data: { ...data, ownerId: user.id } }));
    await auditPipeline(tx, user, meta, {
      entityType: "opportunity", entityId: opportunity.id, action: "create", after: { ...opportunity },
    });
    return opportunity;
  });
}

export async function updateOpportunity(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const previous = await lockOpportunity(tx, id);
    assertOwner(user, previous);
    requireStage(previous, ["REQUIREMENT"], "The requirement can only be edited before it goes to Operations.");
    const data = updateOpportunitySchema.parse(body);
    await checkReferences(tx, data);
    const opportunity = toOpportunity(await tx.opportunity.update({ where: { id }, data }));
    await auditPipeline(tx, user, meta, {
      entityType: "opportunity", entityId: id, action: "change", before: { ...toOpportunity(previous) }, after: { ...opportunity },
    });
    return opportunity;
  });
}

export async function deleteOpportunity(user: AuthenticatedUser, id: string, meta: AuditRequestMeta): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const previous = await lockOpportunity(tx, id);
      assertOwner(user, previous);
      requireStage(previous, ["REQUIREMENT"], "An opportunity with workflow history cannot be deleted.");
      await tx.opportunity.delete({ where: { id } });
      await auditPipeline(tx, user, meta, {
        entityType: "opportunity", entityId: id, action: "remove", before: { ...toOpportunity(previous) }, after: {},
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new ApiError(409, "conflict", "An opportunity with workflow history cannot be deleted.");
    }
    throw error;
  }
}

export async function askFeasibility(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, id);
    assertOwner(user, opportunity);
    requireStage(opportunity, ["REQUIREMENT", "NEGOTIATION", "DECLINED"], "A feasibility round cannot be opened at this stage.");
    const data = askFeasibilitySchema.parse(body);
    const assignee = await tx.user.findFirst({
      where: { id: data.requestedFromId, role: "ops", disabledAt: null }, select: { id: true },
    });
    if (!assignee) throw new ProjectInputError("Choose an active Operations user.", "requestedFromId");

    const latest = await tx.feasibilityRound.findFirst({ where: { opportunityId: id }, orderBy: { round: "desc" } });
    const round = toRound(await tx.feasibilityRound.create({
      data: { ...data, opportunityId: id, askedById: user.id, round: (latest?.round ?? 0) + 1 },
    }));
    await tx.opportunity.update({ where: { id }, data: { status: "FEASIBILITY" } });
    await auditPipeline(tx, user, meta,
      { entityType: "feasibility_round", entityId: round.id, action: "create", after: { ...round } },
      { entityType: "opportunity", entityId: id, action: "change", before: { status: opportunity.status }, after: { status: "FEASIBILITY" } },
    );
    return round;
  });
}

export async function getFeasibilityRound(id: string): Promise<FeasibilityRound> {
  const round = await prisma.feasibilityRound.findUnique({ where: { id } });
  if (!round) throw new ApiError(404, "not_found", "Feasibility round not found.");
  return round;
}

export async function respondToFeasibility(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  const initial = await getFeasibilityRound(id);
  return prisma.$transaction(async (tx) => {
    const opportunity = await lockOpportunity(tx, initial.opportunityId);
    const previous = await tx.feasibilityRound.findUniqueOrThrow({ where: { id } });
    assertRespondent(user, previous);
    if (previous.respondedAt) throw new ApiError(409, "conflict", "This round already has a response.");
    requireStage(opportunity, ["FEASIBILITY"], "The opportunity is no longer awaiting feasibility.");
    const data = respondFeasibilitySchema.parse(body);
    const round = toRound(await tx.feasibilityRound.update({
      where: { id }, data: { ...data, respondedById: user.id, respondedAt: new Date() },
    }));
    await tx.opportunity.update({ where: { id: opportunity.id }, data: { status: "NEGOTIATION" } });
    await auditPipeline(tx, user, meta,
      { entityType: "feasibility_round", entityId: id, action: "submit", before: { ...toRound(previous) }, after: { ...round } },
      { entityType: "opportunity", entityId: opportunity.id, action: "change", before: { status: opportunity.status }, after: { status: "NEGOTIATION" } },
    );
    return round;
  });
}

export async function authorizeOpportunityOwner(user: AuthenticatedUser, id: string) {
  assertOwner(user, await readOpportunity(user, id));
}
