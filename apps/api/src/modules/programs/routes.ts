import { MANAGER_ROLES } from "@nirman/shared";
import { Router } from "express";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { getProgramRollup } from "./rollup";
import {
  createProgramTemplate,
  getProgramTemplate,
  listProgramTemplates,
  setProgramTemplateArchived,
  updateProgramTemplate,
} from "./service";

/** Mounted at /api/programs. Staff read; partnership manages. */
export const programsRouter = Router();
programsRouter.use(requireSession);

programsRouter.get("/", async (req, res) => {
  const includeArchived = (req.query as { includeArchived?: string }).includeArchived === "true";
  res.json(await listProgramTemplates(currentUser(res), includeArchived));
});
programsRouter.post("/", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createProgramTemplate(currentUser(res), req.body, auditMeta(req)));
});
programsRouter.get("/:templateId", async (req, res) => {
  res.json(await getProgramTemplate(currentUser(res), String(req.params.templateId)));
});
programsRouter.put("/:templateId", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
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
