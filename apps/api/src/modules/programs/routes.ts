import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { getProgramRollup } from "./rollup";
import {
  createProgramTemplate,
  getProgramTemplate,
  listProgramTemplates,
  setProgramLeads,
  setProgramTemplateArchived,
  updateProgramTemplate,
} from "./service";

/** Mounted at /api/programs. Staff read; admin and partnership manage. */
export const programsRouter = Router();
programsRouter.use(requireSession);

programsRouter.get("/", async (req, res) => {
  const includeArchived = (req.query as { includeArchived?: string }).includeArchived === "true";
  res.json(await listProgramTemplates(currentUser(res), includeArchived));
});
programsRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createProgramTemplate(currentUser(res), req.body, auditMeta(req)));
});
programsRouter.get("/:templateId", async (req, res) => {
  res.json(await getProgramTemplate(currentUser(res), String(req.params.templateId)));
});
programsRouter.put("/:templateId", jsonBody, async (req, res) => {
  res.json(await updateProgramTemplate(currentUser(res), String(req.params.templateId), req.body, auditMeta(req)));
});
programsRouter.post("/:templateId/archive", async (req, res) => {
  res.json(await setProgramTemplateArchived(currentUser(res), String(req.params.templateId), true, auditMeta(req)));
});
programsRouter.post("/:templateId/restore", async (req, res) => {
  res.json(await setProgramTemplateArchived(currentUser(res), String(req.params.templateId), false, auditMeta(req)));
});
programsRouter.get("/:templateId/rollup", async (req, res) => {
  res.json(await getProgramRollup(currentUser(res), String(req.params.templateId)));
});
programsRouter.put("/:templateId/leads", jsonBody, async (req, res) => {
  res.json(await setProgramLeads(currentUser(res), String(req.params.templateId), req.body, auditMeta(req)));
});
