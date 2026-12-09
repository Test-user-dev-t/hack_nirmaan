import express, { Router, type RequestHandler } from "express";
import { idSchema, requiredText, workbookUploadSchema } from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { currentUser, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { importLineItems, previewLineItems } from "./line-items";
import { commitTrackerWorkbook, previewTrackerWorkbook } from "./tracker-commit";

const maxEncodedLength = Math.ceil((8 * 1024 * 1024) / 3) * 4;
const parseWorkbookJson = express.json({ limit: maxEncodedLength + 1024 });
const workbookJson: RequestHandler = (req, res, next) => {
  if (!req.is("application/json")) {
    throw new ApiError(415, "unsupported_media_type", "Send the request body as JSON.");
  }
  parseWorkbookJson(req, res, next);
};

const workbookSchema = z.strictObject({
  milestoneId: idSchema,
  fileName: requiredText("File name", 255).refine((name) => /\.xlsx$/i.test(name), "Choose an .xlsx workbook."),
  contentBase64: z.string().min(1).max(maxEncodedLength).pipe(z.base64()),
});
const paramsSchema = z.strictObject({ id: idSchema });
const emptyQuery = z.strictObject({});

export const lineItemImportRouter = Router({ mergeParams: true });
lineItemImportRouter.use(requireSession, requireRoles(["ops"]), requireProjectAccess);

lineItemImportRouter.post("/preview", workbookJson, async (req, res) => {
  const { id } = paramsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  const { milestoneId, fileName, contentBase64 } = workbookSchema.parse(req.body);
  res.json(await previewLineItems(id, milestoneId, fileName, Buffer.from(contentBase64, "base64")));
});

lineItemImportRouter.post("/commit", workbookJson, async (req, res) => {
  const { id } = paramsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  const { milestoneId, fileName, contentBase64 } = workbookSchema.parse(req.body);
  res.status(201).json(await importLineItems(
    currentUser(res), id, milestoneId, fileName, Buffer.from(contentBase64, "base64"), auditMeta(req),
  ));
});

export const trackerWorkbookRouter = Router();
trackerWorkbookRouter.use(requireSession, requireRoles(["partnership"]));

trackerWorkbookRouter.post("/preview", workbookJson, async (req, res) => {
  emptyQuery.parse(req.params);
  emptyQuery.parse(req.query);
  const { contentBase64 } = workbookUploadSchema.parse(req.body);
  res.json(await previewTrackerWorkbook(currentUser(res), Buffer.from(contentBase64, "base64")));
});

trackerWorkbookRouter.post("/commit", workbookJson, async (req, res) => {
  emptyQuery.parse(req.params);
  emptyQuery.parse(req.query);
  const { fileName, contentBase64 } = workbookUploadSchema.parse(req.body);
  res.json(await commitTrackerWorkbook(currentUser(res), fileName, Buffer.from(contentBase64, "base64"), auditMeta(req)));
});
