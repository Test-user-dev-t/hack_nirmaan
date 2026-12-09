import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ADMIN_ROLES,
  createEscalationSchema,
  escalationListQuerySchema,
  idParamsSchema,
  requiredText,
  resolveEscalationSchema,
  TEAM_ROLES,
} from "@nirman/shared";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { parsePage } from "@/lib/pagination";
import { assertHasRole } from "@/lib/permissions";
import { assertAnchorAccess } from "@/modules/interactions/access";
import { escalationChanged } from "@/modules/notifications/events";
import { commentOnEscalation, findEscalation, listEscalations, raiseEscalation, resolveEscalation } from "./service";

export const escalationsRouter = Router();

const empty = z.strictObject({});
const commentSchema = z.strictObject({ comment: requiredText("Comment", 4000) });

escalationsRouter.post("/projects/:id/escalations", requireSession, async (req, res, next) => {
  const user = currentUser(res);
  assertHasRole(user, TEAM_ROLES);
  await assertAnchorAccess(user, { projectId: String(req.params.id).trim() });
  next();
}, jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  empty.parse(req.query);
  const input = createEscalationSchema.parse(req.body);
  const meta = auditMeta(req);
  const result = await raiseEscalation(currentUser(res), id, input, meta);
  await escalationChanged(result.interaction, "raised", meta);
  res.status(201).json(result);
});

escalationsRouter.get("/escalations", requireSession, async (req, res) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  empty.parse(req.params);
  const query = escalationListQuerySchema.parse(req.query);
  res.json(await listEscalations(query, parsePage(query)));
});

const requireEscalationAdmin: RequestHandler = async (req, res, next) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  await findEscalation(String(req.params.id).trim());
  res.locals.escalationId = idParamsSchema.parse(req.params).id;
  empty.parse(req.query);
  next();
};

escalationsRouter.post("/escalations/:id/comment", requireSession, requireEscalationAdmin, jsonBody, async (req, res) => {
  const { comment } = commentSchema.parse(req.body);
  const meta = auditMeta(req);
  const result = await commentOnEscalation(currentUser(res), res.locals.escalationId, comment, meta);
  await escalationChanged(result.interaction, "commented", meta);
  res.status(201).json(result);
});

escalationsRouter.post("/escalations/:id/resolve", requireSession, requireEscalationAdmin, jsonBody, async (req, res) => {
  const { resolution } = resolveEscalationSchema.parse(req.body);
  const meta = auditMeta(req);
  const result = await resolveEscalation(currentUser(res), res.locals.escalationId, resolution, meta);
  await escalationChanged(result.interaction, "resolved", meta);
  res.json(result);
});
