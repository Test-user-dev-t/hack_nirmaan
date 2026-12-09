import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import {
  CHANGE_REQUEST_MAKER_ROLES,
  advanceChangeRequest,
  assertChangeRequestAccess,
  createChangeRequest,
  listChangeRequests,
} from "./service";

export const requestsRouter = Router();
const emptyInput = z.strictObject({});

requestsRouter.use(requireSession);
requestsRouter.get("/", async (req, res) => {
  emptyInput.parse(req.params);
  res.json(await listChangeRequests(currentUser(res), req.query));
});
requestsRouter.post("/", requireRoles(CHANGE_REQUEST_MAKER_ROLES), jsonBody, async (req, res) => {
  const created = await createChangeRequest(currentUser(res), req.body, auditMeta(req), req.query);
  res.status(201).json(created);
});

for (const action of ["forward", "donor-decision", "withdraw"] as const) {
  const authorize: RequestHandler<{ id: string }> = async (req, res, next) => {
    await assertChangeRequestAccess(currentUser(res), req.params.id, action);
    next();
  };
  requestsRouter.post(`/:id/${action}`, authorize, jsonBody, async (req, res) => {
    emptyInput.parse(req.query);
    res.json(await advanceChangeRequest(currentUser(res), req.params, action, req.body, auditMeta(req)));
  });
}
