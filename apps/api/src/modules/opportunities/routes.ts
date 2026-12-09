import { Router } from "express";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { notifyUsers } from "@/modules/notifications/service";
import {
  feasibilityAskSchema,
  feasibilityResponseSchema,
  MANAGER_ROLES,
  opportunitySchema,
} from "@nirman/shared";

export const opportunitiesRouter = Router();
opportunitiesRouter.use(requireSession);

opportunitiesRouter.get("/", async (_req, res) => {
  const user = currentUser(res);
  const opportunities = await prisma.opportunity.findMany({
    where: user.role === "admin" || user.role === "partnership"
      ? undefined
      : { feasibilityRounds: { some: { OR: [{ respondedById: null }, { respondedById: user.id }] } } },
    orderBy: { updatedAt: "desc" },
    include: { partner: { select: { id: true, name: true } }, feasibilityRounds: { orderBy: { round: "asc" } } },
  });
  res.json({ opportunities });
});

opportunitiesRouter.post("/", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, MANAGER_ROLES);
  const input = opportunitySchema.parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    const partner = await tx.partner.findUnique({ where: { id: input.partnerId }, select: { id: true } });
    if (!partner) throw new ApiError(404, "not_found", "Donor not found.");
    const opportunity = await tx.opportunity.create({
      data: { ...input, ownerId: user.id, targetValue: input.targetValue ?? null },
    });
    await writeAudit(tx, {
      actorId: user.id,
      entityType: "opportunity",
      entityId: opportunity.id,
      action: "create",
      after: { status: opportunity.status, partnerId: opportunity.partnerId, title: opportunity.title },
    });
    return opportunity;
  });
  res.status(201).json({ opportunity: row });
});

opportunitiesRouter.post("/:id/feasibility", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, MANAGER_ROLES);
  const { askNote } = feasibilityAskSchema.parse(req.body);
  const opportunityId = String(req.params.id);
  const created = await prisma.$transaction(async (tx) => {
    const opportunity = await tx.opportunity.findUnique({ where: { id: opportunityId }, select: { id: true, status: true, title: true } });
    if (!opportunity) throw new ApiError(404, "not_found", "Requirement not found.");
    if (["APPROVED", "DECLINED", "CONVERTED"].includes(opportunity.status)) {
      throw new ApiError(409, "conflict", "This requirement is already closed.");
    }
    const prior = await tx.feasibilityRound.aggregate({ where: { opportunityId }, _max: { round: true } });
    const round = await tx.feasibilityRound.create({ data: { opportunityId, round: (prior._max.round ?? 0) + 1, askedById: user.id, askNote } });
    await tx.opportunity.update({ where: { id: opportunityId }, data: { status: "FEASIBILITY" } });
    const ops = await tx.user.findMany({ where: { role: "ops" }, select: { id: true } });
    await notifyUsers(tx, ops.map(({ id }) => id), {
      kind: "PLAN", title: "Feasibility assessment requested", body: opportunity.title,
      href: `/opportunities/${opportunityId}`, dedupeKey: `feasibility:${round.id}:${user.id}`,
    });
    await writeAudit(tx, { actorId: user.id, entityType: "feasibility_round", entityId: round.id, action: "create", after: { opportunityId, round: round.round, askNote } });
    return round;
  });
  res.status(201).json({ feasibilityRound: created });
});

opportunitiesRouter.post("/feasibility/:roundId/respond", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ["ops"]);
  const input = feasibilityResponseSchema.parse(req.body);
  const roundId = String(req.params.roundId);
  const updated = await prisma.$transaction(async (tx) => {
    const round = await tx.feasibilityRound.findUnique({ where: { id: roundId }, include: { opportunity: { select: { id: true, title: true } } } });
    if (!round) throw new ApiError(404, "not_found", "Feasibility request not found.");
    if (round.respondedAt) throw new ApiError(409, "conflict", "This feasibility round already has a response.");
    const respondedAt = new Date();
    const result = await tx.feasibilityRound.update({
      where: { id: roundId },
      data: { ...input, respondedById: user.id, respondedAt, feasibleTarget: input.feasibleTarget as object | undefined },
    });
    await tx.opportunity.update({ where: { id: round.opportunityId }, data: { status: "NEGOTIATION" } });
    await notifyUsers(tx, [round.askedById], {
      kind: "PLAN", title: "Feasibility response ready", body: round.opportunity.title,
      href: `/opportunities/${round.opportunityId}`, dedupeKey: `feasibility-response:${round.id}`,
    });
    await writeAudit(tx, { actorId: user.id, entityType: "feasibility_round", entityId: result.id, action: "change", after: { opportunityId: result.opportunityId, respondedAt: respondedAt.toISOString(), budgetEstimate: result.budgetEstimate?.toString() ?? null } });
    return result;
  });
  res.json({ feasibilityRound: updated });
});
