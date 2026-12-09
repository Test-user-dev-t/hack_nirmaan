import { Router } from "express";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { createTask, listTasks, TASK_CREATOR_ROLES, TASK_PARTICIPANT_ROLES, updateTaskStatus } from "./service";

export const tasksRouter = Router();

tasksRouter.use(requireSession);
tasksRouter.get("/", async (req, res) => {
  res.json(await listTasks(currentUser(res), req.query));
});
tasksRouter.post("/", requireRoles(TASK_CREATOR_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createTask(currentUser(res), req.body, auditMeta(req)));
});
tasksRouter.post("/:id/status", requireRoles(TASK_PARTICIPANT_ROLES), jsonBody, async (req, res) => {
  res.json(await updateTaskStatus(currentUser(res), String(req.params.id), req.body, auditMeta(req)));
});
