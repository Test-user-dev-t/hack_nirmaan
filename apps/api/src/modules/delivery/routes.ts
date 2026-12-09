import { FIELD_SETUP_ROLES } from "@nirman/shared";
import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { z } from "zod";
import { currentUser, jsonBody, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import {
  countSites,
  createActivity,
  createSite,
  listActivities,
  listSites,
  setActivityArchived,
  setSiteArchived,
  updateActivity,
  updateSite,
} from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);
const param = (value: unknown) => String(value);
const emptyQuery = z.strictObject({});

/** Mounted at /api/projects/:id/sites. Read: project staff. Write: operations and partnership. */
export const sitesRouter = Router({ mergeParams: true });
sitesRouter.use(requireSession, requireProjectAccess);

sitesRouter.get("/", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const id = projectId(req.params);
  const [list, total] = await Promise.all([listSites(user, id, page), countSites(user, id)]);
  res.json({ ...list, page: pageInfo(page, total, list.sites.length) });
});
sitesRouter.post("/", requireRoles(FIELD_SETUP_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createSite(currentUser(res), projectId(req.params), req.body, auditMeta(req)));
});
sitesRouter.patch("/:siteId", requireRoles(FIELD_SETUP_ROLES), jsonBody, async (req, res) => {
  res.json(await updateSite(currentUser(res), projectId(req.params), param(req.params.siteId), req.body, auditMeta(req)));
});
sitesRouter.post("/:siteId/archive", async (req, res) => {
  res.json(await setSiteArchived(currentUser(res), projectId(req.params), param(req.params.siteId), true, auditMeta(req)));
});
sitesRouter.post("/:siteId/restore", async (req, res) => {
  res.json(await setSiteArchived(currentUser(res), projectId(req.params), param(req.params.siteId), false, auditMeta(req)));
});

/** Mounted at /api/projects/:id/activities. */
export const activitiesRouter = Router({ mergeParams: true });
activitiesRouter.use(requireSession, requireProjectAccess);

activitiesRouter.get("/", async (req, res) => {
  res.json(await listActivities(currentUser(res), projectId(req.params)));
});
activitiesRouter.patch("/:activityId", requireRoles(FIELD_SETUP_ROLES), jsonBody, async (req, res) => {
  res.json(await updateActivity(currentUser(res), projectId(req.params), param(req.params.activityId), req.body, auditMeta(req)));
});
activitiesRouter.post("/:activityId/archive", async (req, res) => {
  res.json(await setActivityArchived(currentUser(res), projectId(req.params), param(req.params.activityId), true, auditMeta(req)));
});
activitiesRouter.post("/:activityId/restore", async (req, res) => {
  res.json(await setActivityArchived(currentUser(res), projectId(req.params), param(req.params.activityId), false, auditMeta(req)));
});

/** Mounted at /api/projects/:id/milestones. Adds activities under one milestone. */
export const milestoneActivitiesRouter = Router({ mergeParams: true });
milestoneActivitiesRouter.use(requireSession, requireProjectAccess);

milestoneActivitiesRouter.post("/:milestoneId/activities", requireRoles(FIELD_SETUP_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res
    .status(201)
    .json(await createActivity(currentUser(res), projectId(req.params), param(req.params.milestoneId), req.body, auditMeta(req)));
});
