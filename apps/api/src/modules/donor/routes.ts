import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { reportFormatSchema } from "@nirman/shared";
import { auditMeta } from "@/lib/audit";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { acknowledgeReport, askAboutReport, getDonorThread } from "./feedback";
import { downloadDonorReport, getDonorOverview, getDonorProject, listDonorReports, countDonorReports } from "./service";

/**
 * Mounted at /api/donor. Read-only: the role boundary refuses any write from a donor before it
 * gets here, and every service below starts with the donor access check.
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
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [reports, total] = await Promise.all([listDonorReports(user, page), countDonorReports(user)]);
  res.json({ reports, page: pageInfo(page, total, reports.length) });
});

donorRouter.get("/reports/:snapshotId/download", async (req, res) => {
  const format = reportFormatSchema.parse(req.query.format ?? "pdf");
  const file = await downloadDonorReport(currentUser(res), String(req.params.snapshotId), format);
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
