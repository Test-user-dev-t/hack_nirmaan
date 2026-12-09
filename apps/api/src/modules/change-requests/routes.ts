import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { emptyInputSchema, idParamsSchema, idSchema, ROLES, type Role } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertProjectAccess } from "@/lib/permissions";
import { createReadSasUrl } from "@/modules/storage/blob";
import { createAttachmentUpload } from "./attachments";
import { findChangeRequest, findDecision, getChangeRequestDetail, listChangeRequests } from "./queries";
import { decideChangeRequest, forwardChangeRequest, raiseChangeRequest, withdrawChangeRequest } from "./service";

const editors = ["ops", "partnership"] as const;
const partnership = ["partnership"] as const;
const requestParams = idParamsSchema.extend({ requestId: idSchema });
const attachmentParams = requestParams.extend({ kind: z.enum(["request", "decision"]) });

const access = (roles: readonly Role[]): RequestHandler => async (req, res, next) => {
  await assertProjectAccess(currentUser(res), String(req.params.id), roles);
  next();
};

/** Mounted at /api/projects/:id/change-requests. */
export const changeRequestsRouter = Router({ mergeParams: true });
changeRequestsRouter.use(requireSession);

changeRequestsRouter.get("/", access(ROLES), async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await listChangeRequests(id, req.query));
});
changeRequestsRouter.post("/", access(editors), jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.status(201).json(await raiseChangeRequest(currentUser(res), id, req.body, auditMeta(req)));
});
changeRequestsRouter.post("/attachment-upload", access(editors), jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await createAttachmentUpload(currentUser(res), id, req.body));
});
changeRequestsRouter.get("/:requestId", access(ROLES), async (req, res) => {
  const { id, requestId } = requestParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await getChangeRequestDetail(id, requestId));
});
changeRequestsRouter.get("/:requestId/history", access(ROLES), async (req, res) => {
  const { id, requestId } = requestParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await getChangeRequestDetail(id, requestId));
});
changeRequestsRouter.get("/:requestId/attachments/:kind", access(ROLES), async (req, res) => {
  const { id, requestId, kind } = attachmentParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  const request = await findChangeRequest(id, requestId);
  const key = kind === "request" ? request.attachmentBlobKey : (await findDecision(requestId))?.evidenceBlobKey;
  if (!key) throw new ApiError(404, "not_found", "Attachment not found.");
  const { url, expiresAt } = await createReadSasUrl(key);
  res.json({ readUrl: url, expiresAt });
});
changeRequestsRouter.post("/:requestId/forward", access(partnership), jsonBody, async (req, res) => {
  const { id, requestId } = requestParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  emptyInputSchema.parse(req.body);
  res.json(await forwardChangeRequest(currentUser(res), id, requestId, auditMeta(req)));
});
changeRequestsRouter.post("/:requestId/donor-decision", access(partnership), jsonBody, async (req, res) => {
  const { id, requestId } = requestParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await decideChangeRequest(currentUser(res), id, requestId, req.body, auditMeta(req)));
});
changeRequestsRouter.post("/:requestId/withdraw", access(editors), jsonBody, async (req, res) => {
  const { id, requestId } = requestParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await withdrawChangeRequest(currentUser(res), id, requestId, req.body, auditMeta(req)));
});
