import { Router } from "express";
import { ADMIN_ROLES } from "@nirman/shared";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { CHANGE_REQUEST_MAKER_ROLES, createChangeRequest, decideChangeRequest, listChangeRequests } from "./service";

export const requestsRouter = Router();

requestsRouter.use(requireSession);
requestsRouter.get("/", async (req, res) => {
  res.json(await listChangeRequests(currentUser(res), req.query));
});
requestsRouter.post("/", requireRoles(CHANGE_REQUEST_MAKER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createChangeRequest(currentUser(res), req.body, auditMeta(req)));
});
requestsRouter.post("/:id/decision", requireRoles(ADMIN_ROLES), jsonBody, async (req, res) => {
  res.json(await decideChangeRequest(currentUser(res), String(req.params.id), req.body, auditMeta(req)));
});
