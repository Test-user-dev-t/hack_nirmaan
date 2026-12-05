import { Router } from "express";
import { currentUser, requireProjectAccess, requireSession } from "@/http/middleware";
import { getDashboardSummary, getKpiProgress } from "./service";

export const dashboardRouter = Router();

dashboardRouter.get("/summary", requireSession, async (_req, res) => {
  res.json(await getDashboardSummary(currentUser(res)));
});

dashboardRouter.get("/projects/:id/kpis", requireSession, requireProjectAccess, async (req, res) => {
  res.json({ kpis: await getKpiProgress(currentUser(res), String(req.params.id)) });
});
