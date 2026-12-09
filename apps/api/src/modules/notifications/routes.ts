import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import {
  getPreferences,
  getPushPublicKey,
  listNotifications,
  markAllRead,
  markRead,
  setPreferences,
  subscribePush,
  unreadCount,
  unsubscribePush,
} from "./service";

/**
 * Mounted at /api/notifications. Every signed-in role has an inbox of its own, so each handler is
 * pinned to the caller: nobody can read, mark or register for anyone else.
 */
export const notificationsRouter = Router();
notificationsRouter.use(requireSession);

notificationsRouter.get("/", async (req, res) => {
  res.json(await listNotifications(currentUser(res), req.query));
});

notificationsRouter.get("/unread-count", async (_req, res) => {
  res.json(await unreadCount(currentUser(res)));
});

notificationsRouter.post("/read-all", jsonBody, async (_req, res) => {
  res.json({ ok: true, ...await markAllRead(currentUser(res)) });
});

notificationsRouter.get("/preferences", async (_req, res) => {
  res.json(await getPreferences(currentUser(res)));
});

notificationsRouter.put("/preferences", jsonBody, async (req, res) => {
  res.json(await setPreferences(currentUser(res), req.body));
});

notificationsRouter.get("/push/public-key", (_req, res) => {
  res.json(getPushPublicKey());
});

notificationsRouter.post("/push/subscribe", jsonBody, async (req, res) => {
  res.status(201).json(await subscribePush(currentUser(res), req.body));
});

notificationsRouter.post("/push/unsubscribe", jsonBody, async (req, res) => {
  res.json(await unsubscribePush(currentUser(res), req.body));
});

notificationsRouter.post("/:id/read", jsonBody, async (req, res) => {
  res.json({ ok: true, ...await markRead(currentUser(res), String(req.params.id)) });
});
