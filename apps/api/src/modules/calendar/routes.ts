import { Router } from "express";
import { currentUser, requireSession } from "@/http/middleware";
import { listCalendar } from "./service";

export const calendarRouter = Router();

calendarRouter.get("/", requireSession, async (req, res) => {
  res.json(await listCalendar(currentUser(res), req.query));
});
