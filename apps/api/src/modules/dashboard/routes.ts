import { Router } from "express";
import { emptyInputSchema, idParamsSchema } from "@nirman/shared";
import { currentUser, requireProjectAccess, requireSession } from "@/http/middleware";
import { getDashboardSummary, getKpiProgress } from "./service";
import { getProjectTimeline } from "./timeline";

export const dashboardRouter = Router();

dashboardRouter.get("/summary", requireSession, async (_req, res) => {
  res.json(await getDashboardSummary(currentUser(res)));
});

dashboardRouter.get("/projects/:id/kpis", requireSession, requireProjectAccess, async (req, res) => {
  res.json({ kpis: await getKpiProgress(currentUser(res), String(req.params.id)) });
});

/** Mounted at /api/projects/:id/timeline. */
export const timelineRouter = Router({ mergeParams: true });
timelineRouter.get("/", requireSession, requireProjectAccess, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await getProjectTimeline(currentUser(res), id));
});
