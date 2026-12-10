import { Router, type RequestHandler } from "express";
import { ADMIN_ROLES } from "@nirman/shared";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import {
  createPerson,
  disableUser,
  enableUser,
  getPeopleOptions,
  listPersonProjects,
  revokePartnerContact,
  updateStaffRole,
} from "./service";

const requireAdmin: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  next();
};

/** Mounted at /api/people. Admin only: manage staff roles, account status, field coordinators, and funder contacts. */
export const peopleRouter = Router();
peopleRouter.use(requireSession, requireAdmin);

peopleRouter.get("/", async (_req, res) => {
  res.json(await getPeopleOptions(currentUser(res)));
});

peopleRouter.get("/:userId/projects", async (req, res) => {
  res.json(await listPersonProjects(currentUser(res), req.params.userId));
});

peopleRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createPerson(currentUser(res), req.body, auditMeta(req)));
});

peopleRouter.patch("/:userId/role", jsonBody, async (req, res) => {
  res.json(
    await updateStaffRole(currentUser(res), String(req.params.userId), req.body, auditMeta(req))
  );
});

peopleRouter.post("/:userId/disable", jsonBody, async (req, res) => {
  res.json(await disableUser(currentUser(res), String(req.params.userId), req.body, auditMeta(req)));
});

peopleRouter.post("/:userId/enable", async (req, res) => {
  res.json(await enableUser(currentUser(res), String(req.params.userId), auditMeta(req)));
});

peopleRouter.post("/contacts/:contactId/revoke", async (req, res) => {
  res.json(
    await revokePartnerContact(currentUser(res), String(req.params.contactId), auditMeta(req))
  );
});
