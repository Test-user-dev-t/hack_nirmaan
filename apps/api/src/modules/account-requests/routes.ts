import { Router } from "express";
import { ADMIN_ROLES } from "@nirman/shared";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { ACCOUNT_REQUEST_MAKER_ROLES, createAccountRequest, decideAccountRequest, listAccountRequests } from "./service";

export const accountRequestsRouter = Router();

accountRequestsRouter.use(requireSession);
accountRequestsRouter.get("/", async (req, res) => {
  res.json(await listAccountRequests(currentUser(res), req.query));
});
accountRequestsRouter.post("/", requireRoles(ACCOUNT_REQUEST_MAKER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createAccountRequest(currentUser(res), req.body, auditMeta(req)));
});
accountRequestsRouter.post("/:id/decision", requireRoles(ADMIN_ROLES), jsonBody, async (req, res) => {
  const result = await decideAccountRequest(currentUser(res), String(req.params.id), req.body, auditMeta(req));
  res.set("Cache-Control", "no-store").json(result);
});
