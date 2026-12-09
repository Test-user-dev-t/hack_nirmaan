import { Router } from "express";
import { reportFormatSchema } from "@nirman/shared";
import { currentUser, requireSession } from "@/http/middleware";
import { downloadDonorReport, getDonorOverview, getDonorProject, listDonorReports } from "./service";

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

donorRouter.get("/reports", async (_req, res) => {
  res.json({ reports: await listDonorReports(currentUser(res)) });
});

donorRouter.get("/reports/:snapshotId/download", async (req, res) => {
  const format = reportFormatSchema.parse(req.query.format ?? "pdf");
  const file = await downloadDonorReport(currentUser(res), String(req.params.snapshotId), format);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});
