import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import {
  createGrant,
  createPartner,
  getGrant,
  getPartner,
  listPartners,
  setFunding,
  updateGrant,
  updatePartner,
} from "./service";

/** /api/partners. Every function checks the role; project links also check membership. */
export const partnersRouter = Router();
partnersRouter.use(requireSession);

partnersRouter.get("/", async (_req, res) => {
  res.json({ partners: await listPartners(currentUser(res)) });
});
partnersRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createPartner(currentUser(res), req.body));
});
partnersRouter.get("/:partnerId", async (req, res) => {
  res.json({ partner: await getPartner(currentUser(res), String(req.params.partnerId)) });
});
partnersRouter.put("/:partnerId", jsonBody, async (req, res) => {
  res.json(await updatePartner(currentUser(res), String(req.params.partnerId), req.body));
});
partnersRouter.post("/:partnerId/grants", jsonBody, async (req, res) => {
  res.status(201).json(await createGrant(currentUser(res), String(req.params.partnerId), req.body));
});

/** /api/grants */
export const grantsRouter = Router();
grantsRouter.use(requireSession);

grantsRouter.get("/:grantId", async (req, res) => {
  res.json({ grant: await getGrant(currentUser(res), String(req.params.grantId)) });
});
grantsRouter.put("/:grantId", jsonBody, async (req, res) => {
  res.json(await updateGrant(currentUser(res), String(req.params.grantId), req.body));
});
grantsRouter.put("/:grantId/funding/:projectId", jsonBody, async (req, res) => {
  res.json(await setFunding(currentUser(res), String(req.params.grantId), String(req.params.projectId), req.body));
});
