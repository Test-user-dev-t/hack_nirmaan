import { Router } from "express";
import { idParamsSchema, idSchema } from "@nirman/shared";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { noBody, noQuery, partnershipOnly, requirePipelineAccess } from "@/modules/opportunities/access";
import { createReadSasUrl } from "@/modules/storage/blob";
import { createEvidenceUpload } from "./evidence";
import { renderProposalDocx, renderProposalPdf } from "./export";
import { exportVersionQuerySchema } from "./inputs";
import {
  appendProposalVersion, decisionEvidence, getExportVersion, getProposal, recordDecision, sendProposal,
} from "./service";

export const proposalsRouter = Router();
const evidenceParamsSchema = idParamsSchema.extend({ decisionId: idSchema });
const read = requirePipelineAccess("proposal");
const write = requirePipelineAccess("proposal", partnershipOnly);

proposalsRouter.use(requireSession);
proposalsRouter.get("/:id", read, noQuery, noBody, async (req, res) => {
  res.json(await getProposal(currentUser(res), req.params.id.trim()));
});
proposalsRouter.post("/:id/versions", write, noQuery, jsonBody, async (req, res) => {
  res.status(201).json(await appendProposalVersion(
    { user: currentUser(res), meta: auditMeta(req) }, res.locals.opportunityId, req.body, req.params.id.trim()
  ));
});
proposalsRouter.get("/:id/export", read, noBody, async (req, res) => {
  const { format, versionId } = exportVersionQuerySchema.parse(req.query);
  const proposal = await getExportVersion(currentUser(res), req.params.id.trim(), versionId);
  const buffer = format === "pdf" ? await renderProposalPdf(proposal) : await renderProposalDocx(proposal);
  res.attachment(`proposal-v${proposal.version.versionNo}.${format}`).send(buffer);
});
proposalsRouter.post("/:id/sent", write, noQuery, jsonBody, async (req, res) => {
  const version = await sendProposal(
    { user: currentUser(res), meta: auditMeta(req) }, res.locals.opportunityId, req.params.id.trim(), req.body
  );
  res.json({ version });
});
proposalsRouter.post("/:id/donor-decision", write, noQuery, jsonBody, async (req, res) => {
  const decision = await recordDecision(
    { user: currentUser(res), meta: auditMeta(req) }, res.locals.opportunityId, req.params.id.trim(), req.body
  );
  res.status(201).json({ decision });
});
proposalsRouter.post("/:id/evidence/upload-url", write, noQuery, jsonBody, async (req, res) => {
  res.json(await createEvidenceUpload(currentUser(res), req.params.id.trim(), req.body));
});
proposalsRouter.get("/:id/donor-decisions/:decisionId/evidence", read, noQuery, noBody, async (req, res) => {
  const { id, decisionId } = evidenceParamsSchema.parse(req.params);
  const key = await decisionEvidence(currentUser(res), id, decisionId);
  const sas = await createReadSasUrl(key);
  res.json({ readUrl: sas.url, expiresAt: sas.expiresAt });
});
