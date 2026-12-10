import { Router } from "express";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { acknowledgeReport, askAboutReport, getDonorThread } from "./feedback";
import { downloadDonorReport, readDonorReport } from "./report-reading";
import { getDonorOverview, getDonorProject, getDonorReports } from "./service";

/**
 * Mounted at /api/donor. Every service checks access before returning or recording data.
 */
export const donorRouter = Router();
donorRouter.use(requireSession);

donorRouter.get("/overview", async (_req, res) => {
  res.json(await getDonorOverview(currentUser(res)));
});

donorRouter.get("/projects/:projectId", async (req, res) => {
  res.json({ project: await getDonorProject(currentUser(res), String(req.params.projectId)) });
});

donorRouter.get("/reports", async (req, res) => {
  res.json(await getDonorReports(currentUser(res), req.query.projectId, req.query));
});

donorRouter.get("/reports/:snapshotId", async (req, res) => {
  const report = await readDonorReport(currentUser(res), String(req.params.snapshotId));
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ report });
});

donorRouter.get("/reports/:snapshotId/download", async (req, res) => {
  const file = await downloadDonorReport(currentUser(res), String(req.params.snapshotId), req.query.format);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});

donorRouter.get("/reports/:snapshotId/thread", async (req, res) => {
  res.json(await getDonorThread(currentUser(res), String(req.params.snapshotId)));
});

donorRouter.post("/reports/:snapshotId/acknowledge", jsonBody, async (req, res) => {
  const result = await acknowledgeReport(currentUser(res), String(req.params.snapshotId), req.body, auditMeta(req));
  res.status(result.created ? 201 : 200).json(result);
});

donorRouter.post("/reports/:snapshotId/messages", jsonBody, async (req, res) => {
  res.status(201).json(await askAboutReport(currentUser(res), String(req.params.snapshotId), req.body, auditMeta(req)));
});
