import { json, Router, type RequestHandler } from "express";
import { opportunityParamsSchema, proposalParamsSchema } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { emptyInput, partnershipOnly, pipelineId, readRoles, resourceAccess } from "@/modules/opportunities/access";
import { authorizeOpportunityOwner } from "@/modules/opportunities/service";
import {
  authorizeProposalOwner, createProposal, createProposalVersion, exportProposal, getProposal, markProposalSent, readProposal,
  recordProposalDecision,
} from "./service";

export const proposalsRouter = Router();

const read = [requireSession, requireRoles(readRoles)];
const write = [requireSession, requireRoles(partnershipOnly)];
const own = [...write, resourceAccess(proposalParamsSchema, authorizeProposalOwner)];

// The shared proposal contract allows hundreds of items and lengthy narrative sections.
const parseProposalJson = json({ limit: "1mb" });
const proposalBody: RequestHandler = (req, res, next) => {
  if (!req.is("application/json")) {
    next(new ApiError(415, "unsupported_media_type", "Send the request body as JSON."));
    return;
  }
  parseProposalJson(req, res, next);
};

proposalsRouter.post(
  "/opportunities/:id/proposal", ...write, resourceAccess(opportunityParamsSchema, authorizeOpportunityOwner), proposalBody,
  async (req, res) => {
    emptyInput.parse(req.query);
    res.status(201).json(await createProposal(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
  }
);

proposalsRouter.get("/proposals/:id", ...read, async (req, res) => {
  const { id } = proposalParamsSchema.parse(req.params);
  await readProposal(currentUser(res), id);
  emptyInput.parse(req.query);
  res.json(await getProposal(id));
});

proposalsRouter.post("/proposals/:id/versions", ...own, proposalBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await createProposalVersion(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});

proposalsRouter.get("/proposals/:id/export", ...read, async (req, res) => {
  const { id } = proposalParamsSchema.parse(req.params);
  const { opportunity } = await readProposal(currentUser(res), id);
  const { bytes, mime, filename } = await exportProposal(opportunity, id, req.query);
  res.attachment(filename).type(mime).send(bytes);
});

proposalsRouter.post("/proposals/:id/sent", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await markProposalSent(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});

proposalsRouter.post("/proposals/:id/donor-decision", ...own, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await recordProposalDecision(currentUser(res), pipelineId(res), req.body, auditMeta(req)));
});
