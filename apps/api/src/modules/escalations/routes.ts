import { Router } from "express";
import { z } from "zod";
import {
  ADMIN_ROLES,
  ROLES,
  createEscalationSchema,
  escalationParamsSchema,
  escalationQuerySchema,
  idSchema,
  resolveEscalationSchema,
} from "@nirman/shared";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertProjectAccess, staffProjectFilter } from "@/lib/permissions";
import { ESCALATION_CREATOR_ROLES, createEscalation, listEscalations, resolveEscalation } from "./service";

export const escalationsRouter = Router();
const empty = z.strictObject({});
const requireAdmin = requireRoles(ADMIN_ROLES);

escalationsRouter.post("/escalations", requireSession, requireRoles(ESCALATION_CREATOR_ROLES), jsonBody, async (req, res) => {
  const user = currentUser(res);
  const projectId = idSchema.safeParse(req.body?.projectId);
  if (projectId.success) await assertProjectAccess(user, projectId.data, ESCALATION_CREATOR_ROLES);
  empty.parse(req.query);
  const data = createEscalationSchema.parse(req.body);
  res.status(201).json(await createEscalation(user, data, auditMeta(req)));
});

escalationsRouter.get("/escalations", requireSession, requireAdmin, async (req, res) => {
  res.json(await listEscalations(escalationQuerySchema.parse(req.query)));
});

const projectParams = z.strictObject({ projectId: idSchema });
const projectQuery = escalationQuerySchema.omit({ projectId: true });

escalationsRouter.get("/projects/:projectId/escalations", requireSession, requireRoles(ROLES), async (req, res) => {
  const { projectId } = projectParams.parse(req.params);
  const user = currentUser(res);
  await assertProjectAccess(user, projectId, ROLES);
  const query = projectQuery.parse(req.query);
  res.json(await listEscalations({ ...query, projectId }, { project: staffProjectFilter(user) }));
});

escalationsRouter.post("/escalations/:id/resolve", requireSession, requireAdmin, jsonBody, async (req, res) => {
  const { id } = escalationParamsSchema.parse(req.params);
  empty.parse(req.query);
  const { resolution } = resolveEscalationSchema.parse(req.body);
  res.json(await resolveEscalation(currentUser(res), id, resolution, auditMeta(req)));
});
