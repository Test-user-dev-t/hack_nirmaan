import { Router } from "express";
import { currentUser, requireSession } from "@/http/middleware";
import { getOpsOverview } from "./service";

/** Mounted at /api/ops. Operations, partnership and admin: what needs chasing across their projects. */
export const opsRouter = Router();
opsRouter.use(requireSession);

opsRouter.get("/overview", async (_req, res) => {
  res.json(await getOpsOverview(currentUser(res)));
});
