import { Router } from "express";
import { currentUser, requireSession } from "@/http/middleware";
import { getOpsOverview } from "./service";
import { getProjectWork, listOperationsWork } from "./work";
import { ApiError } from "@/http/errors";

/** Mounted at /api/ops. Operations, partnership and admin: what needs chasing across their projects. */
export const opsRouter = Router();
opsRouter.use(requireSession);

opsRouter.get("/overview", async (_req, res) => {
  res.json(await getOpsOverview(currentUser(res)));
});

opsRouter.get("/work", async (_req, res) => {
  res.json(await listOperationsWork(currentUser(res)));
});

opsRouter.get("/projects/:id", async (req, res) => {
  const work = await getProjectWork(currentUser(res), req.params.id);
  if (!work) throw new ApiError(404, "not_found", "Project not found.");
  res.json(work);
});
