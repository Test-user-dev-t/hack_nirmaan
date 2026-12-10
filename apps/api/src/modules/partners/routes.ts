import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { renderUtilisationCertificate } from "@/modules/reports/utilisation-certificate";
import { addInstalment, cancelInstalment, listGrantInstalments } from "./instalments";
import { getFunderTimeline } from "./timeline";
import { getFunderPortfolio } from "./portfolio";
import { getUtilisationCertificate } from "./utilisation-certificate";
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
partnersRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createPartner(currentUser(res), req.body));
});
// Declared before "/:partnerId" so "portfolio" is not read as a partner id.
partnersRouter.get("/portfolio", async (_req, res) => {
  res.json(await getFunderPortfolio(currentUser(res)));
});
partnersRouter.get("/:partnerId/timeline", async (req, res) => {
  res.json(await getFunderTimeline(currentUser(res), String(req.params.partnerId)));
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
grantsRouter.get("/:grantId/utilisation-certificate", async (req, res) => {
  const data = await getUtilisationCertificate(currentUser(res), req.params, req.query);
  const file = await renderUtilisationCertificate(data);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});
grantsRouter.put("/:grantId", jsonBody, async (req, res) => {
  res.json(await updateGrant(currentUser(res), String(req.params.grantId), req.body));
});
grantsRouter.put("/:grantId/funding/:projectId", jsonBody, async (req, res) => {
  res.json(await setFunding(currentUser(res), String(req.params.grantId), String(req.params.projectId), req.body));
});
grantsRouter.get("/:grantId/instalments", async (req, res) => {
  res.json(await listGrantInstalments(currentUser(res), String(req.params.grantId)));
});
grantsRouter.post("/:grantId/instalments", jsonBody, async (req, res) => {
  res.status(201).json(await addInstalment(currentUser(res), String(req.params.grantId), req.body, auditMeta(req)));
});
grantsRouter.post("/:grantId/instalments/:instalmentId/cancel", jsonBody, async (req, res) => {
  res.json(
    await cancelInstalment(currentUser(res), String(req.params.grantId), String(req.params.instalmentId), req.body, auditMeta(req))
  );
});
