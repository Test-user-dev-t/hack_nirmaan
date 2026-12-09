import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ADMIN_ROLES, TEAM_ROLES, createEscalationSchema, escalationListQuerySchema,
  idParamsSchema, requiredText, resolveEscalationSchema, type TeamRole,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { parsePage } from "@/lib/pagination";
import { assertHasRole } from "@/lib/permissions";
import { assertInteractionAccess } from "@/modules/interactions/access";
import { commentOnEscalation, listEscalations, raiseEscalation, resolveEscalation } from "./service";

const empty = z.strictObject({});
const commentSchema = z.strictObject({ comment: requiredText("Comment", 4000) });
const normalizeTeam = (value: unknown) => {
  if (value === "PARTNERSHIP") return "partnership";
  if (value === "OPERATIONS") return "ops";
  return value;
};
const createBody = z.preprocess((value) => {
  if (typeof value !== "object" || value === null || !("againstRole" in value)) return value;
  return { ...value, againstRole: normalizeTeam(value.againstRole) };
}, createEscalationSchema);

export const projectEscalationsRouter = Router({ mergeParams: true });
export const escalationsRouter = Router();

const raiseAccess: RequestHandler = async (req, res, next) => {
  await assertInteractionAccess(currentUser(res), { projectId: String(req.params.id).trim() }, TEAM_ROLES);
  next();
};

projectEscalationsRouter.post("/", requireSession, raiseAccess, jsonBody, async (req, res) => {
  const user = currentUser(res);
  const { id } = idParamsSchema.parse(req.params);
  empty.parse(req.query);
  const data = createBody.parse(req.body);
  const escalation = await raiseEscalation({ id: user.id, role: user.role as TeamRole }, id, data, auditMeta(req));
  res.status(201).json({ escalation });
});

escalationsRouter.get("/", requireSession, async (req, res) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  empty.parse(req.params);
  const { limit, cursor, ...filters } = escalationListQuerySchema.parse(req.query);
  res.json(await listEscalations(filters, parsePage({ limit, cursor })));
});

const adminEscalationAccess: RequestHandler = async (req, res, next) => {
  const user = currentUser(res);
  assertHasRole(user, ADMIN_ROLES);
  const escalation = await prisma.escalation.findUnique({ where: { id: String(req.params.id).trim() } });
  if (!escalation) throw new ApiError(404, "not_found", "Escalation not found.");
  // Admin has organization-wide project access.
  res.locals.escalation = escalation;
  next();
};

escalationsRouter.post("/:id/comment", requireSession, adminEscalationAccess, jsonBody, async (req, res) => {
  idParamsSchema.parse(req.params);
  empty.parse(req.query);
  const { comment } = commentSchema.parse(req.body);
  res.status(201).json(await commentOnEscalation(res.locals.escalation, currentUser(res).id, comment, auditMeta(req)));
});

escalationsRouter.post("/:id/resolve", requireSession, adminEscalationAccess, jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  empty.parse(req.query);
  const { resolution } = resolveEscalationSchema.parse(req.body);
  res.json({ escalation: await resolveEscalation(id, currentUser(res).id, resolution, auditMeta(req)) });
});
