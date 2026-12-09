import { Router } from "express";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { changeRequestSchema, donorDecisionSchema, OPERATIONS_ROLES } from "@nirman/shared";
import { notifyUsers } from "@/modules/notifications/service";

const projectIdFrom = (params: object) => String((params as { id?: string }).id);
export const changeRequestsRouter = Router({ mergeParams: true });
changeRequestsRouter.use(requireSession, requireProjectAccess);

changeRequestsRouter.get("/", async (req, res) => {
  const changeRequests = await prisma.changeRequest.findMany({
    where: { projectId: projectIdFrom(req.params) },
    orderBy: { createdAt: "desc" },
    include: { activity: { select: { id: true, title: true, budgetAmount: true, dueDate: true } }, raisedBy: { select: { id: true, name: true, role: true } }, forwardedBy: { select: { id: true, name: true } } },
  });
  const ids = changeRequests.map(({ id }) => id);
  const decisions = await prisma.donorDecision.findMany({ where: { subjectType: "CHANGE_REQUEST", subjectId: { in: ids } }, orderBy: { createdAt: "asc" }, include: { recordedBy: { select: { name: true } } } });
  res.json({ changeRequests: changeRequests.map((row) => ({ ...row, donorDecisions: decisions.filter((decision) => decision.subjectId === row.id) })) });
});

changeRequestsRouter.post("/", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, [...OPERATIONS_ROLES, "partnership"]);
  const projectId = projectIdFrom(req.params);
  const input = changeRequestSchema.parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    if (input.activityId) {
      const belongs = await tx.activity.count({ where: { id: input.activityId, milestone: { projectId } } });
      if (!belongs) throw new ApiError(400, "invalid_input", "Choose a line item from this project.");
    }
    const changeRequest = await tx.changeRequest.create({ data: { ...input, projectId, raisedById: user.id } });
    const recipients = await tx.projectMember.findMany({ where: { projectId, userId: { not: user.id } }, select: { userId: true } });
    await notifyUsers(tx, recipients.map(({ userId }) => userId), { projectId, kind: "PLAN", title: "Change request raised", body: input.reason, href: `/projects/${projectId}`, dedupeKey: `change-request:${changeRequest.id}` });
    await writeAudit(tx, { actorId: user.id, entityType: "change_request", entityId: changeRequest.id, action: "create", after: { projectId, activityId: input.activityId, type: input.type, reason: input.reason, status: changeRequest.status } });
    return changeRequest;
  });
  res.status(201).json({ changeRequest: row });
});

changeRequestsRouter.post("/:requestId/forward", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ["partnership"]);
  const projectId = projectIdFrom(req.params);
  const requestId = String((req.params as { requestId?: string }).requestId);
  const row = await prisma.$transaction(async (tx) => {
    const prior = await tx.changeRequest.findFirst({ where: { id: requestId, projectId } });
    if (!prior) throw new ApiError(404, "not_found", "Change request not found.");
    if (prior.status !== "PENDING") throw new ApiError(409, "conflict", "Only pending change requests can be forwarded.");
    const forwardedAt = new Date();
    const forwarded = await tx.changeRequest.update({ where: { id: prior.id }, data: { status: "FORWARDED_TO_DONOR", forwardedById: user.id, forwardedAt } });
    await writeAudit(tx, { actorId: user.id, entityType: "change_request", entityId: prior.id, action: "change", before: { status: prior.status }, after: { status: forwarded.status, forwardedAt: forwardedAt.toISOString() } });
    const recipients = await tx.projectMember.findMany({ where: { projectId, role: "OPS_MANAGER" }, select: { userId: true } });
    await notifyUsers(tx, recipients.map(({ userId }) => userId), { projectId, kind: "PLAN", title: "Change request sent to donor", body: prior.reason, href: `/projects/${projectId}`, dedupeKey: `change-forwarded:${prior.id}` });
    return forwarded;
  });
  res.json({ changeRequest: row });
});

changeRequestsRouter.post("/:requestId/donor-decision", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ["partnership"]);
  const projectId = projectIdFrom(req.params);
  const requestId = String((req.params as { requestId?: string }).requestId);
  const input = donorDecisionSchema.parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    const request = await tx.changeRequest.findFirst({ where: { id: requestId, projectId }, include: { activity: true } });
    if (!request) throw new ApiError(404, "not_found", "Change request not found.");
    if (request.status !== "FORWARDED_TO_DONOR") throw new ApiError(409, "conflict", "Forward the request to the donor before recording their decision.");
    const status = input.outcome === "APPROVED" ? "APPROVED" : input.outcome === "REJECTED" ? "REJECTED" : "PENDING";
    const decision = await tx.donorDecision.create({ data: { subjectType: "CHANGE_REQUEST", subjectId: request.id, ...input, recordedById: user.id } });
    const updated = await tx.changeRequest.update({ where: { id: request.id }, data: { status } });
    if (input.outcome === "APPROVED" && request.activityId && request.activity) {
      const activityData: { budgetAmount?: { increment: string }; dueDate?: Date } = {};
      if (request.type === "BUDGET_OVERRUN" && request.requestedAmount) activityData.budgetAmount = { increment: request.requestedAmount.toString() };
      if (request.type === "TIMELINE_DELAY" && request.requestedDueDate) activityData.dueDate = request.requestedDueDate;
      if (Object.keys(activityData).length) {
        await tx.activity.update({ where: { id: request.activityId }, data: activityData });
        await writeAudit(tx, { actorId: user.id, entityType: "activity", entityId: request.activityId, action: "update_plan", before: { budgetAmount: request.activity.budgetAmount?.toString() ?? null, dueDate: request.activity.dueDate?.toISOString() ?? null }, after: { approvedChangeRequestId: request.id, budgetIncrease: activityData.budgetAmount?.increment ?? null, newDueDate: activityData.dueDate?.toISOString() ?? null } });
      }
    }
    await writeAudit(tx, { actorId: user.id, entityType: "change_request", entityId: request.id, action: "change", before: { status: request.status }, after: { status: updated.status, donorDecisionId: decision.id, outcome: input.outcome, decidedOn: input.decidedOn.toISOString() } });
    const recipients = await tx.projectMember.findMany({ where: { projectId, userId: { not: user.id } }, select: { userId: true } });
    await notifyUsers(tx, recipients.map(({ userId }) => userId), { projectId, kind: "REVIEW", title: `Donor ${input.outcome.toLowerCase().replaceAll("_", " ")}`, body: request.reason, href: `/projects/${projectId}`, dedupeKey: `change-decision:${decision.id}` });
    return { changeRequest: updated, donorDecision: decision };
  });
  res.json(row);
});
