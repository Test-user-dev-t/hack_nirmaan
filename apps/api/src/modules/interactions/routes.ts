import { Router } from "express";
import { z } from "zod";
import {
  createInteractionSchema,
  idParamsSchema,
  idSchema,
  interactionListQuerySchema,
  pageQuerySchema,
  readUrlQuerySchema,
  TEAM_ROLES,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { parsePage } from "@/lib/pagination";
import { assertHasRole } from "@/lib/permissions";
import { interactionAckRequested } from "@/modules/notifications/events";
import { ProjectInputError } from "@/modules/projects/errors";
import { createReadSasUrl } from "@/modules/storage/blob";
import { assertAnchorAccess, COMMUNICATION_READ_ROLES, findAccessibleInteraction } from "./access";
import { acknowledgeInteraction, assertRequiredReader, createInteraction, listInteractions, listUnacknowledged } from "./service";

export const interactionsRouter = Router();

const empty = z.strictObject({});
const paging = pageQuerySchema.omit({ q: true }).strict();
const listQuery = interactionListQuerySchema.safeExtend({
  authorId: idSchema.optional(),
  activityId: idSchema.optional(),
  changeRequestId: idSchema.optional(),
});

for (const [path, anchor, secondary] of [
  ["/projects/:id/interactions", "projectId", "opportunityId"],
  ["/opportunities/:id/interactions", "opportunityId", "projectId"],
] as const) {
  interactionsRouter.get(path, requireSession, async (req, res) => {
    const user = currentUser(res);
    assertHasRole(user, COMMUNICATION_READ_ROLES);
    await assertAnchorAccess(user, { [anchor]: String(req.params.id).trim() });
    const { id } = idParamsSchema.parse(req.params);
    const filters = listQuery.parse(req.query);
    if (filters[anchor] && filters[anchor] !== id) {
      throw new ProjectInputError("The filter must match the URL.", anchor);
    }
    res.json(await listInteractions(user, { ...filters, [anchor]: id }, parsePage(filters)));
  });

  interactionsRouter.post(path, requireSession, async (req, res, next) => {
    const user = currentUser(res);
    assertHasRole(user, TEAM_ROLES);
    await assertAnchorAccess(user, { [anchor]: String(req.params.id).trim() });
    next();
  }, jsonBody, async (req, res) => {
    const user = currentUser(res);
    const raw: unknown = req.body;
    const body = raw && typeof raw === "object" && !Array.isArray(raw)
      ? raw as Record<string, unknown>
      : null;
    const secondaryId = body?.[secondary];
    if (typeof secondaryId === "string" && secondaryId.trim()) {
      await assertAnchorAccess(user, { [secondary]: secondaryId.trim() });
    }
    const { id } = idParamsSchema.parse(req.params);
    empty.parse(req.query);
    const input = createInteractionSchema.parse(body ? { ...body, [anchor]: body[anchor] ?? id } : raw);
    if (input[anchor] !== id) throw new ProjectInputError("The record must match the URL.", anchor);
    const meta = auditMeta(req);
    const interaction = await createInteraction(user, input, meta);
    await interactionAckRequested(interaction, meta);
    res.status(201).json({ interaction });
  });
}

interactionsRouter.post("/interactions/:id/ack", requireSession, async (req, res, next) => {
  const user = currentUser(res);
  assertHasRole(user, TEAM_ROLES);
  const interaction = await findAccessibleInteraction(user, String(req.params.id).trim());
  await assertRequiredReader(user.id, interaction.id);
  next();
}, jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  empty.parse(req.query);
  empty.parse(req.body);
  res.json(await acknowledgeInteraction(currentUser(res), id, auditMeta(req)));
});

interactionsRouter.get("/me/unacknowledged", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, COMMUNICATION_READ_ROLES);
  empty.parse(req.params);
  res.json(await listUnacknowledged(user, parsePage(paging.parse(req.query))));
});

interactionsRouter.get("/interactions/:id/attachments/read-url", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, COMMUNICATION_READ_ROLES);
  const interaction = await findAccessibleInteraction(user, String(req.params.id).trim());
  idParamsSchema.parse(req.params);
  const { blobName } = readUrlQuerySchema.strict().parse(req.query);
  if (!interaction.attachments.includes(blobName)) {
    throw new ApiError(404, "not_found", "This attachment is not on this interaction.");
  }
  const sas = await createReadSasUrl(blobName);
  res.json({ readUrl: sas.url, expiresAt: sas.expiresAt });
});
