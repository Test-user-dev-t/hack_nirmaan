import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "./service";

export const notificationsRouter = Router();
notificationsRouter.use(requireSession);

notificationsRouter.get("/", async (_req, res) => {
  res.json(await listNotifications(currentUser(res)));
});

notificationsRouter.post("/read-all", jsonBody, async (_req, res) => {
  await markAllNotificationsRead(currentUser(res));
  res.json({ ok: true });
});

notificationsRouter.post("/:notificationId/read", jsonBody, async (req, res) => {
  await markNotificationRead(currentUser(res), String(req.params.notificationId));
  res.json({ ok: true });
});
