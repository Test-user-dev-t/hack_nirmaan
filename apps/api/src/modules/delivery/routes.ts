import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { emptyInputSchema, FIELD_SETUP_ROLES } from "@nirman/shared";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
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

/** Mounted at /api/projects/:id/sites. Read: project staff. Write: operations, partnership, admin. */
export const sitesRouter = Router({ mergeParams: true });
sitesRouter.use(requireSession, requireProjectAccess);

sitesRouter.get("/", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const id = projectId(req.params);
  const [list, total] = await Promise.all([listSites(user, id, page), countSites(user, id)]);
  res.json({ ...list, page: pageInfo(page, total, list.sites.length) });
});
sitesRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createSite(currentUser(res), projectId(req.params), req.body, auditMeta(req)));
});
sitesRouter.patch("/:siteId", jsonBody, async (req, res) => {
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
  emptyInputSchema.parse(req.query);
  res.json(await listActivities(currentUser(res), projectId(req.params)));
});
activitiesRouter.patch("/:activityId", jsonBody, async (req, res) => {
  assertHasRole(currentUser(res), FIELD_SETUP_ROLES);
  emptyInputSchema.parse(req.query);
  res.json(await updateActivity(currentUser(res), projectId(req.params), param(req.params.activityId), req.body, auditMeta(req)));
});
activitiesRouter.post("/:activityId/archive", jsonBody, async (req, res) => {
  assertHasRole(currentUser(res), FIELD_SETUP_ROLES);
  emptyInputSchema.parse(req.query);
  emptyInputSchema.parse(req.body);
  res.json(await setActivityArchived(currentUser(res), projectId(req.params), param(req.params.activityId), true, auditMeta(req)));
});
activitiesRouter.post("/:activityId/restore", jsonBody, async (req, res) => {
  assertHasRole(currentUser(res), FIELD_SETUP_ROLES);
  emptyInputSchema.parse(req.query);
  emptyInputSchema.parse(req.body);
  res.json(await setActivityArchived(currentUser(res), projectId(req.params), param(req.params.activityId), false, auditMeta(req)));
});

/** Mounted at /api/projects/:id/milestones. Adds activities under one milestone. */
export const milestoneActivitiesRouter = Router({ mergeParams: true });
milestoneActivitiesRouter.use(requireSession, requireProjectAccess);

milestoneActivitiesRouter.post("/:milestoneId/activities", jsonBody, async (req, res) => {
  assertHasRole(currentUser(res), FIELD_SETUP_ROLES);
  emptyInputSchema.parse(req.query);
  res
    .status(201)
    .json(await createActivity(currentUser(res), projectId(req.params), param(req.params.milestoneId), req.body, auditMeta(req)));
});
