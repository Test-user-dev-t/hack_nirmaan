import { Router } from "express";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { interactionSchema, OPERATIONS_ROLES } from "@nirman/shared";
import { notifyUsers } from "@/modules/notifications/service";

export const interactionsRouter = Router({ mergeParams: true });
interactionsRouter.use(requireSession, requireProjectAccess);
const projectIdFrom = (params: object) => String((params as { id?: string }).id);

interactionsRouter.get("/", async (req, res) => {
  const projectId = projectIdFrom(req.params);
  const interactions = await prisma.interaction.findMany({
    where: { projectId },
    orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
    include: { author: { select: { id: true, name: true, role: true } }, acknowledgements: { include: { user: { select: { id: true, name: true } } } } },
  });
  res.json({ interactions });
});

interactionsRouter.post("/", jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, [...OPERATIONS_ROLES, "partnership"]);
  const projectId = projectIdFrom(req.params);
  const input = interactionSchema.parse({ ...req.body, projectId });
  const created = await prisma.$transaction(async (tx) => {
    const interaction = await tx.interaction.create({ data: { ...input, projectId, authorId: user.id, occurredAt: new Date(input.occurredAt) } });
    const recipients = await tx.projectMember.findMany({ where: { projectId, userId: { not: user.id } }, select: { userId: true } });
    if (recipients.length) {
      await tx.interactionAck.createMany({ data: recipients.map(({ userId }) => ({ interactionId: interaction.id, userId })) });
      await notifyUsers(tx, recipients.map(({ userId }) => userId), {
        projectId, kind: "COMMENT", title: "Project update needs acknowledgement",
        body: input.summary, href: `/projects/${projectId}`, dedupeKey: `interaction:${interaction.id}`,
      });
    }
    await writeAudit(tx, { actorId: user.id, entityType: "interaction", entityId: interaction.id, action: "create", after: { projectId, type: interaction.type, occurredAt: interaction.occurredAt.toISOString() } });
    return interaction;
  });
  res.status(201).json({ interaction: created });
});

interactionsRouter.post("/:interactionId/ack", async (req, res) => {
  const user = currentUser(res);
  const projectId = projectIdFrom(req.params);
  const ack = await prisma.interactionAck.findFirst({
    where: { interactionId: String(req.params.interactionId), userId: user.id, interaction: { projectId } },
    select: { id: true, acknowledgedAt: true },
  });
  if (!ack) throw new ApiError(404, "not_found", "Acknowledgement request not found.");
  const acknowledgedAt = ack.acknowledgedAt ?? new Date();
  await prisma.interactionAck.update({ where: { id: ack.id }, data: { acknowledgedAt } });
  res.json({ acknowledgedAt: acknowledgedAt.toISOString() });
});

export const myAcknowledgementsRouter = Router();
myAcknowledgementsRouter.use(requireSession);
myAcknowledgementsRouter.get("/unacknowledged", async (_req, res) => {
  const user = currentUser(res);
  const rows = await prisma.interactionAck.findMany({
    where: { userId: user.id, acknowledgedAt: null, interaction: { project: { members: { some: { userId: user.id } } } } },
    orderBy: { requiredAt: "asc" },
    include: { interaction: { include: { project: { select: { id: true, code: true, name: true } }, author: { select: { name: true } } } } },
  });
  res.json({ acknowledgements: rows });
});
