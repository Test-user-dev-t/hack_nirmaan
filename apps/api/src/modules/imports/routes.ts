import { Router, type RequestHandler } from "express";
import { idSchema } from "@nirman/shared";
import { currentUser, emptyInput, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertProjectAccess } from "@/lib/permissions";
import { importLineItems, previewLineItems } from "./line-items";

const opsProject: RequestHandler = async (req, res, next) => {
  await assertProjectAccess(currentUser(res), String(req.params.id), ["ops"]);
  next();
};

/** Mounted at /api/projects/:id/import/line-items. */
export const lineItemImportRouter = Router({ mergeParams: true });
lineItemImportRouter.use(requireSession, opsProject);

lineItemImportRouter.post("/preview", jsonBody, async (req, res) => {
  const projectId = idSchema.parse(req.params.id);
  emptyInput.parse(req.query);
  res.json(await previewLineItems(projectId, req.body));
});

lineItemImportRouter.post("/", jsonBody, async (req, res) => {
  const projectId = idSchema.parse(req.params.id);
  emptyInput.parse(req.query);
  const result = await importLineItems(currentUser(res), projectId, req.body, auditMeta(req));
  res.status(result.created ? 201 : 200).json(result);
});
