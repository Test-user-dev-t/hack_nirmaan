import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ROLES, TEAM_ROLES, createInteractionSchema, idParamsSchema, idSchema,
  interactionListQuerySchema, pageQuerySchema, readUrlQuerySchema, type StaffRole,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { parsePage } from "@/lib/pagination";
import { assertHasRole } from "@/lib/permissions";
import { assertInteractionAccess } from "./access";
import { acknowledgeInteraction, createInteraction, listInteractions, listUnacknowledged, readAttachment } from "./service";

const empty = z.strictObject({});
const timelineQuery = interactionListQuerySchema.safeExtend({
  authorId: idSchema.optional(),
  activityId: idSchema.optional(),
  changeRequestId: idSchema.optional(),
});
type Anchor = "projectId" | "opportunityId";

function anchorAccess(anchor: Anchor, roles: readonly StaffRole[]): RequestHandler {
  return async (req, res, next) => {
    await assertInteractionAccess(currentUser(res), { [anchor]: String(req.params.id).trim() }, roles);
    next();
  };
}

function assertRouteAnchor(supplied: string | null | undefined, id: string, anchor: Anchor): void {
  if (supplied != null && supplied !== id) {
    throw new ApiError(400, "invalid_input", "The record must match the URL.", { [anchor]: "Use the ID from the URL." });
  }
}

function anchoredRouter(anchor: Anchor): Router {
  const router = Router({ mergeParams: true });
  const other = anchor === "projectId" ? "opportunityId" : "projectId";
  router.get("/", requireSession, anchorAccess(anchor, ROLES), async (req, res) => {
    const user = currentUser(res);
    const { id } = idParamsSchema.parse(req.params);
    const { from, to, limit, cursor, ...filters } = timelineQuery.parse(req.query);
    assertRouteAnchor(filters[anchor], id, anchor);

    res.json(await listInteractions({ id: user.id, role: user.role as StaffRole }, {
      ...filters,
      [anchor]: id,
      occurredAt: { gte: from, lte: to },
    }, parsePage({ limit, cursor })));
  });

  router.post("/", requireSession, anchorAccess(anchor, TEAM_ROLES), jsonBody, async (req, res) => {
    const user = currentUser(res);
    const body: unknown = req.body;
    const fields = typeof body === "object" && body !== null && !Array.isArray(body)
      ? body as Record<string, unknown>
      : undefined;
    const secondary = fields?.[other];
    if (typeof secondary === "string" && secondary.trim()) {
      await assertInteractionAccess(user, { [other]: secondary.trim() }, TEAM_ROLES);
    }

    const { id } = idParamsSchema.parse(req.params);
    empty.parse(req.query);
    const parsed = createInteractionSchema.parse(fields ? { ...fields, [anchor]: fields[anchor] ?? id } : body);
    assertRouteAnchor(parsed[anchor], id, anchor);
    res.status(201).json({ interaction: await createInteraction(user.id, parsed, auditMeta(req)) });
  });
  return router;
}

export const projectInteractionsRouter = anchoredRouter("projectId");
export const opportunityInteractionsRouter = anchoredRouter("opportunityId");
export const interactionsRouter = Router();
export const unacknowledgedRouter = Router();

function interactionAccess(requireReader: boolean): RequestHandler {
  return async (req, res, next) => {
    const user = currentUser(res);
    assertHasRole(user, ROLES);
    const row = await prisma.interaction.findUnique({
      where: { id: String(req.params.id).trim() },
      select: {
        projectId: true,
        opportunityId: true,
        attachments: !requireReader,
        acks: requireReader ? { where: { userId: user.id }, select: { id: true } } : false,
      },
    });
    if (!row) throw new ApiError(404, "not_found", "Interaction not found.");
    await assertInteractionAccess(user, row);
    if (requireReader && !row.acks.length) {
      throw new ApiError(403, "forbidden", "You are not a required reader for this interaction.");
    }
    res.locals.attachments = row.attachments;
    next();
  };
}

interactionsRouter.post("/:id/ack", requireSession, interactionAccess(true), jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  empty.parse(req.query);
  empty.parse(req.body);
  res.json({ ack: await acknowledgeInteraction(id, currentUser(res).id, auditMeta(req)) });
});

interactionsRouter.get("/:id/attachment-url", requireSession, interactionAccess(false), async (req, res) => {
  idParamsSchema.parse(req.params);
  const { blobName } = readUrlQuerySchema.strict().parse(req.query);
  res.json(await readAttachment(res.locals.attachments, blobName));
});

unacknowledgedRouter.get("/", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ROLES);
  empty.parse(req.params);
  const page = parsePage(pageQuerySchema.omit({ q: true }).strict().parse(req.query));
  res.json(await listUnacknowledged({ id: user.id, role: user.role as StaffRole }, page));
});
