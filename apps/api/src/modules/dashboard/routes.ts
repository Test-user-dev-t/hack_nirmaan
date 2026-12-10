import { Router } from "express";
import { idSchema, ROLES } from "@nirman/shared";
import { z } from "zod";
import { currentUser, requireProjectAccess, requireSession } from "@/http/middleware";
import { assertHasRole } from "@/lib/permissions";
import { getDashboardSummary, getKpiProgress } from "./service";

export const dashboardRouter = Router();
const emptyQuery = z.strictObject({});
const projectParams = z.object({ id: idSchema });

dashboardRouter.get("/summary", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ROLES);
  emptyQuery.parse(req.query);
  res.json(await getDashboardSummary(user));
});

dashboardRouter.get("/projects/:id/kpis", requireSession, requireProjectAccess, async (req, res) => {
  const { id } = projectParams.parse(req.params);
  emptyQuery.parse(req.query);
  res.json({ kpis: await getKpiProgress(currentUser(res), id) });
});
