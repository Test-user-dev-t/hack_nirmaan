import { Router } from "express";
import { idSchema, ROLES } from "@nirman/shared";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { noBody, noQuery, partnershipOnly, requirePipelineAccess, requirePipelineRole } from "./access";
import { convertOpportunity } from "./convert";
import {
  askFeasibility, createOpportunity, deleteOpportunity, getOpportunity, listOpportunities, listRounds,
  respondToFeasibility, updateOpportunity,
} from "./service";
import { appendProposalVersion } from "@/modules/proposals/service";

export const opportunitiesRouter = Router();
export const feasibilityRouter = Router();
export const donorOpportunityRouter = Router();

opportunitiesRouter.use(requireSession);
opportunitiesRouter.get("/", requirePipelineRole(ROLES), noBody, async (req, res) => {
  res.json(await listOpportunities(currentUser(res), req.query));
});
opportunitiesRouter.post("/", requirePipelineRole(partnershipOnly), noQuery, jsonBody, async (req, res) => {
  const opportunity = await createOpportunity({ user: currentUser(res), meta: auditMeta(req) }, req.body);
  res.status(201).json({ opportunity });
});
opportunitiesRouter.get("/:id", requirePipelineAccess("opportunity"), noQuery, noBody, async (req, res) => {
  res.json({ opportunity: await getOpportunity(currentUser(res), req.params.id.trim()) });
});
opportunitiesRouter.patch("/:id", requirePipelineAccess("opportunity", partnershipOnly), noQuery, jsonBody, async (req, res) => {
  const opportunity = await updateOpportunity({ user: currentUser(res), meta: auditMeta(req) }, req.params.id.trim(), req.body);
  res.json({ opportunity });
});
opportunitiesRouter.delete("/:id", requirePipelineAccess("opportunity", partnershipOnly), noQuery, noBody, async (req, res) => {
  await deleteOpportunity({ user: currentUser(res), meta: auditMeta(req) }, req.params.id.trim());
  res.status(204).end();
});
opportunitiesRouter.get("/:id/feasibility", requirePipelineAccess("opportunity"), noQuery, noBody, async (req, res) => {
  res.json({ rounds: await listRounds(currentUser(res), req.params.id.trim()) });
});
opportunitiesRouter.post("/:id/feasibility", requirePipelineAccess("opportunity", partnershipOnly), noQuery, jsonBody, async (req, res) => {
  const round = await askFeasibility({ user: currentUser(res), meta: auditMeta(req) }, req.params.id.trim(), req.body);
  res.status(201).json({ round });
});
opportunitiesRouter.post("/:id/proposal", requirePipelineAccess("opportunity", partnershipOnly), noQuery, jsonBody, async (req, res) => {
  res.status(201).json(await appendProposalVersion(
    { user: currentUser(res), meta: auditMeta(req) }, req.params.id.trim(), req.body
  ));
});
opportunitiesRouter.post("/:id/convert", requirePipelineAccess("opportunity", partnershipOnly), noQuery, jsonBody, async (req, res) => {
  const result = await convertOpportunity({ user: currentUser(res), meta: auditMeta(req) }, req.params.id.trim(), req.body);
  res.status(result.created ? 201 : 200).json({ projectId: result.projectId });
});

feasibilityRouter.post("/:id/respond", requireSession, requirePipelineAccess("feasibility", ["ops"]), noQuery, jsonBody, async (req, res) => {
  const round = await respondToFeasibility(
    { user: currentUser(res), meta: auditMeta(req) }, res.locals.opportunityId, req.params.id.trim(), req.body
  );
  res.json({ round });
});

donorOpportunityRouter.get("/:partnerId/opportunities", requireSession, requirePipelineRole(ROLES), noBody, async (req, res) => {
  // The list applies the caller's opportunity scope before parsing its filters.
  res.json(await listOpportunities(currentUser(res), req.query, idSchema.parse(req.params.partnerId)));
});
