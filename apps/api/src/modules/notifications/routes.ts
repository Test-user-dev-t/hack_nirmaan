import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { listCalendar } from "./calendar";
import { expenseBillLink, listInboxExpenses } from "./expense-inbox";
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
 * Mounted at /api/notifications. Messages and delivery settings belong to the caller. Staff work
 * and calendar endpoints apply the project and role rules for the underlying records.
 */
export const notificationsRouter = Router();
notificationsRouter.use(requireSession);

notificationsRouter.get("/", async (req, res) => {
  res.json(await listNotifications(currentUser(res), req.query));
});

notificationsRouter.get("/calendar{/:projectId}", async (req, res) => {
  res.json(await listCalendar(currentUser(res), req.params.projectId));
});

notificationsRouter.get("/expense-queue", async (req, res) => {
  res.json(await listInboxExpenses(currentUser(res), req.query));
});

notificationsRouter.get("/expense-bill/:projectId/:expenseId", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { url } = await expenseBillLink(currentUser(res), String(req.params.projectId), String(req.params.expenseId));
  res.json({ url });
});

notificationsRouter.get("/unread-count", async (_req, res) => {
  res.json(await unreadCount(currentUser(res)));
});

notificationsRouter.post("/read-all", jsonBody, async (_req, res) => {
  res.json(await markAllRead(currentUser(res)));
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
  res.json(await markRead(currentUser(res), String(req.params.id)));
});
