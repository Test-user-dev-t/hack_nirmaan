import { MANAGER_ROLES } from "@nirman/shared";
import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { addInstalment, cancelInstalment, listGrantInstalments } from "./instalments";
import { getFunderPortfolio } from "./portfolio";
import {
  createGrant,
  countPartners,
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

partnersRouter.get("/", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [partners, total] = await Promise.all([listPartners(user, page), countPartners(user, page.q)]);
  res.json({ partners, page: pageInfo(page, total, partners.length) });
});
partnersRouter.post("/", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createPartner(currentUser(res), req.body));
});
// Declared before "/:partnerId" so "portfolio" is not read as a partner id.
partnersRouter.get("/portfolio", async (_req, res) => {
  res.json(await getFunderPortfolio(currentUser(res)));
});
partnersRouter.get("/:partnerId", async (req, res) => {
  res.json({ partner: await getPartner(currentUser(res), String(req.params.partnerId)) });
});
partnersRouter.put("/:partnerId", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.json(await updatePartner(currentUser(res), String(req.params.partnerId), req.body));
});
partnersRouter.post("/:partnerId/grants", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createGrant(currentUser(res), String(req.params.partnerId), req.body));
});

/** /api/grants */
export const grantsRouter = Router();
grantsRouter.use(requireSession);

grantsRouter.get("/:grantId", async (req, res) => {
  res.json({ grant: await getGrant(currentUser(res), String(req.params.grantId)) });
});
grantsRouter.put("/:grantId", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.json(await updateGrant(currentUser(res), String(req.params.grantId), req.body));
});
grantsRouter.put("/:grantId/funding/:projectId", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.json(await setFunding(currentUser(res), String(req.params.grantId), String(req.params.projectId), req.body));
});
grantsRouter.get("/:grantId/instalments", async (req, res) => {
  res.json(await listGrantInstalments(currentUser(res), String(req.params.grantId)));
});
grantsRouter.post("/:grantId/instalments", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await addInstalment(currentUser(res), String(req.params.grantId), req.body, auditMeta(req)));
});
grantsRouter.post("/:grantId/instalments/:instalmentId/cancel", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.json(
    await cancelInstalment(currentUser(res), String(req.params.grantId), String(req.params.instalmentId), req.body, auditMeta(req))
  );
});
