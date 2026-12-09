import { Router } from "express";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { escalationSchema, OPERATIONS_ROLES, resolveEscalationSchema } from "@nirman/shared";
import { notifyUsers } from "@/modules/notifications/service";

export const escalationsRouter = Router();
escalationsRouter.use(requireSession);

// The admin inbox is deliberately read-only except for recording a resolution.
escalationsRouter.get("/", async (_req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ["admin"]);
  const escalations = await prisma.escalation.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: { project: { select: { id: true, code: true, name: true } }, raisedBy: { select: { id: true, name: true, role: true } }, resolvedBy: { select: { id: true, name: true } } },
  });
  res.json({ escalations });
});

escalationsRouter.post("/:id/resolve", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ["admin"]);
  const { resolution } = resolveEscalationSchema.parse(req.body);
  const id = String(req.params.id);
  const updated = await prisma.$transaction(async (tx) => {
    const prior = await tx.escalation.findUnique({ where: { id }, select: { id: true, status: true, projectId: true } });
    if (!prior) throw new ApiError(404, "not_found", "Escalation not found.");
    if (prior.status === "RESOLVED") throw new ApiError(409, "conflict", "This escalation is already resolved.");
    const resolvedAt = new Date();
    const row = await tx.escalation.update({ where: { id }, data: { status: "RESOLVED", resolvedById: user.id, resolution, resolvedAt } });
    await writeAudit(tx, { actorId: user.id, entityType: "escalation", entityId: id, action: "resolve", after: { status: row.status, resolution, resolvedAt: resolvedAt.toISOString() } });
    await notifyUsers(tx, [row.raisedById], { projectId: row.projectId, kind: "REVIEW", title: "Escalation resolved", body: resolution, href: `/projects/${row.projectId ?? ""}`, dedupeKey: `escalation-resolved:${id}` });
    return row;
  });
  res.json({ escalation: updated });
});

export const projectEscalationsRouter = Router({ mergeParams: true });
projectEscalationsRouter.use(requireSession, requireProjectAccess);
const projectIdFrom = (params: object) => String((params as { id?: string }).id);
projectEscalationsRouter.get("/", async (req, res) => {
  const escalations = await prisma.escalation.findMany({ where: { projectId: projectIdFrom(req.params) }, orderBy: { createdAt: "desc" } });
  res.json({ escalations });
});
projectEscalationsRouter.post("/", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, [...OPERATIONS_ROLES, "partnership"]);
  const projectId = projectIdFrom(req.params);
  const input = escalationSchema.parse({ ...req.body, projectId });
  const row = await prisma.$transaction(async (tx) => {
    const escalation = await tx.escalation.create({ data: { ...input, projectId, raisedById: user.id } });
    const admins = await tx.user.findMany({ where: { role: "admin" }, select: { id: true } });
    await notifyUsers(tx, admins.map(({ id }) => id), { projectId, kind: "BLOCKER", title: "Project escalation", body: input.reason, href: "/escalations", dedupeKey: `escalation:${escalation.id}` });
    await writeAudit(tx, { actorId: user.id, entityType: "escalation", entityId: escalation.id, action: "create", after: { projectId, againstRole: escalation.againstRole, reason: escalation.reason } });
    return escalation;
  });
  res.status(201).json({ escalation: row });
});
