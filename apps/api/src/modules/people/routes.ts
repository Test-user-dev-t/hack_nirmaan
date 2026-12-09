import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { ADMIN_ROLES, teamUserParamsSchema, updateUserTeamSchema } from "@nirman/shared";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import {
  createPerson,
  disableUser,
  enableUser,
  getPeopleOptions,
  revokePartnerContact,
  updateStaffRole,
} from "./service";

import { getUserTeam, updateUserTeam } from "./team";

const emptyQuery = z.strictObject({});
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

peopleRouter.get("/:userId/team", async (req, res) => {
  const { userId } = teamUserParamsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  res.json(await getUserTeam(userId));
});

peopleRouter.patch("/:userId/team", jsonBody, async (req, res) => {
  const { userId } = teamUserParamsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  res.json(await updateUserTeam(currentUser(res), userId, updateUserTeamSchema.parse(req.body), auditMeta(req)));
});
