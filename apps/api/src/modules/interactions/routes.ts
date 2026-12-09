import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ROLES,
  createInteractionSchema,
  interactionParamsSchema,
  interactionQuerySchema,
  opportunityInteractionParamsSchema,
  projectInteractionParamsSchema,
  readUrlQuerySchema,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { createReadSasUrl } from "@/modules/storage/blob";
import {
  INTERACTION_WRITER_ROLES,
  assertInteractionAccess,
  assertInteractionCreateAccess,
  assertInteractionParentAccess,
} from "./access";
import { acknowledgeInteraction, createInteraction, listInteractions, listUnacknowledged } from "./service";

export const interactionsRouter = Router();
const requireReader = requireRoles(ROLES);
const requireWriter = requireRoles(INTERACTION_WRITER_ROLES);
const empty = z.strictObject({});

interactionsRouter.post("/interactions", requireSession, requireWriter, jsonBody, async (req, res) => {
  const user = currentUser(res);
  await assertInteractionCreateAccess(user, req.body);
  empty.parse(req.query);
  const data = createInteractionSchema.parse(req.body);
  res.status(201).json(await createInteraction(user, data, auditMeta(req)));
});

interactionsRouter.get("/projects/:projectId/interactions", requireSession, requireReader, async (req, res) => {
  const parent = projectInteractionParamsSchema.parse(req.params);
  const user = currentUser(res);
  await assertInteractionParentAccess(user, parent);
  res.json(await listInteractions(user, parent, interactionQuerySchema.parse(req.query)));
});

interactionsRouter.get("/opportunities/:opportunityId/interactions", requireSession, requireReader, async (req, res) => {
  const parent = opportunityInteractionParamsSchema.parse(req.params);
  const user = currentUser(res);
  await assertInteractionParentAccess(user, parent);
  res.json(await listInteractions(user, parent, interactionQuerySchema.parse(req.query)));
});

const requireInteraction: RequestHandler = async (req, res, next) => {
  const { id } = interactionParamsSchema.parse(req.params);
  res.locals.interaction = await assertInteractionAccess(currentUser(res), id);
  next();
};

type InteractionAccess = Awaited<ReturnType<typeof assertInteractionAccess>>;

interactionsRouter.post("/interactions/:id/ack", requireSession, requireWriter, requireInteraction, jsonBody, async (req, res) => {
  const { id } = res.locals.interaction as InteractionAccess;
  empty.parse(req.query);
  empty.parse(req.body ?? {});
  res.json(await acknowledgeInteraction(currentUser(res), id, auditMeta(req)));
});

interactionsRouter.get("/interactions/:id/attachments/read-url", requireSession, requireReader, requireInteraction, async (req, res) => {
  const { blobName } = readUrlQuerySchema.strict().parse(req.query);
  const interaction = res.locals.interaction as InteractionAccess;
  if (!interaction.attachments.includes(blobName)) {
    throw new ApiError(404, "not_found", "Attachment not found on this interaction.");
  }
  const { url, expiresAt } = await createReadSasUrl(blobName);
  res.json({ readUrl: url, expiresAt });
});

interactionsRouter.get("/me/unacknowledged", requireSession, requireReader, async (req, res) => {
  res.json(await listUnacknowledged(currentUser(res), interactionQuerySchema.parse(req.query)));
});
