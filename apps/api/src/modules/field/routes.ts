import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { idSchema } from "@nirman/shared";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { assertFieldScope } from "@/lib/permissions";
import { countFieldUpdates, getFieldToday, listFieldUpdates } from "./queries";
import { correctFieldUpdate, createFieldUpdate, getFieldBlockerPhoto, getFieldUpdate, listFieldBlockers, raiseFieldBlocker } from "./service";

/**
 * Mounted at /api/field. Only field coordinators get past the services' scope check, which also
 * pins every read and write to their own site.
 */
export const fieldRouter = Router();
fieldRouter.use(requireSession);
fieldRouter.use(async (_req, res, next) => {
  await assertFieldScope(currentUser(res));
  next();
});

fieldRouter.get("/today", async (_req, res) => {
  res.json(await getFieldToday(currentUser(res)));
});

fieldRouter.get("/submissions", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [updates, total] = await Promise.all([listFieldUpdates(user, page), countFieldUpdates(user)]);
  res.json({ updates, page: pageInfo(page, total, updates.length) });
});

fieldRouter.get("/submissions/:submissionId", async (req, res) => {
  res.json({ update: await getFieldUpdate(currentUser(res), idSchema.parse(req.params.submissionId)) });
});

fieldRouter.post("/submissions", jsonBody, async (req, res) => {
  const result = await createFieldUpdate(currentUser(res), req.body);
  res.status(result.duplicate ? 200 : 201).json(result);
});

fieldRouter.post("/submissions/:submissionId/correct", jsonBody, async (req, res) => {
  const result = await correctFieldUpdate(currentUser(res), idSchema.parse(req.params.submissionId), req.body);
  res.status(result.duplicate ? 200 : 201).json(result);
});

fieldRouter.get("/blockers", async (_req, res) => {
  res.json({ blockers: await listFieldBlockers(currentUser(res)) });
});

fieldRouter.get("/blockers/:blockerId/photo", async (req, res) => {
  const { url, expiresAt } = await getFieldBlockerPhoto(currentUser(res), req.params.blockerId);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ readUrl: url, expiresAt });
});

fieldRouter.post("/blockers", jsonBody, async (req, res) => {
  const result = await raiseFieldBlocker(currentUser(res), req.body);
  res.status(result.duplicate ? 200 : 201).json(result);
});
