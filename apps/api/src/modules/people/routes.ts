import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { createPerson, getPeopleOptions } from "./service";

/** Mounted at /api/people. Admin only: set up field coordinators and funder contacts. */
export const peopleRouter = Router();
peopleRouter.use(requireSession);

peopleRouter.get("/", async (_req, res) => {
  res.json(await getPeopleOptions(currentUser(res)));
});

peopleRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createPerson(currentUser(res), req.body));
});
