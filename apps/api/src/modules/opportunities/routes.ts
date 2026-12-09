import { Router } from "express";
import { feasibilityRoundParamsSchema, opportunityParamsSchema } from "@nirman/shared";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import {
  assertRespondent, emptyInput, opsOnly, partnershipOnly, pipelineId, readOpportunity, readRoles, resourceAccess,
} from "./access";
import { convertOpportunity } from "./conversion";
import {
  askFeasibility, authorizeOpportunityOwner, createOpportunity, deleteOpportunity, getFeasibilityRound, getOpportunity,
  listOpportunities, respondToFeasibility, updateOpportunity,
} from "./service";

export const opportunitiesRouter = Router();

const read = [requireSession, requireRoles(readRoles)];
const create = [requireSession, requireRoles(partnershipOnly)];
const own = [...create, resourceAccess(opportunityParamsSchema, authorizeOpportunityOwner)];
const respond = [
  requireSession,
  requireRoles(opsOnly),
  resourceAccess(feasibilityRoundParamsSchema, async (user, id) => assertRespondent(user, await getFeasibilityRound(id))),
];

opportunitiesRouter.get("/opportunities", ...read, async (req, res) => {
  emptyInput.parse(req.params);
  res.json(await listOpportunities(currentUser(res), req.query));
});

opportunitiesRouter.post("/opportunities", ...create, jsonBody, async (req, res) => {
  emptyInput.parse(req.params);
  emptyInput.parse(req.query);
  res.status(201).json(await createOpportunity(currentUser(res), req.body, auditMeta(req)));
});

opportunitiesRouter.get("/opportunities/:id", ...read, async (req, res) => {
  const user = currentUser(res);
  const { id } = opportunityParamsSchema.parse(req.params);
  const opportunity = await readOpportunity(user, id);
  emptyInput.parse(req.query);
  res.json(await getOpportunity(user, opportunity));
});

opportunitiesRouter.patch("/opportunities/:id", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await updateOpportunity(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});

opportunitiesRouter.delete("/opportunities/:id", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  emptyInput.parse(req.body ?? {});
  await deleteOpportunity(currentUser(res), pipelineId(res), auditMeta(req));
  res.status(204).end();
});

opportunitiesRouter.post("/opportunities/:id/feasibility", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await askFeasibility(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});

opportunitiesRouter.post("/feasibility/:id/respond", ...respond, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await respondToFeasibility(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});

opportunitiesRouter.post("/opportunities/:id/convert", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await convertOpportunity(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});
