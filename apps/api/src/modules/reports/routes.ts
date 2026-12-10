import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { reportFormatSchema } from "@nirman/shared";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { listReportWork } from "./worklist";
import { addReportDue, cancelReportDue, listReportDues } from "./dues";
import { getStaffThreads, replyToFunder } from "@/modules/donor/feedback";
import { getIssueAudience, issueReport } from "./issue";
import { downloadReport, generateReport, getReport, listReports, countReports, previewReport, previewReportPdf } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** Mounted at /api/projects/:id/reports. */
export const reportsRouter = Router({ mergeParams: true });
reportsRouter.use(requireSession, requireProjectAccess);

reportsRouter.get("/", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const id = projectId(req.params);
  const [reports, total] = await Promise.all([listReports(user, id, page), countReports(user, id)]);
  res.json({ reports, page: pageInfo(page, total, reports.length) });
});

// The funder's expected reports. Declared before "/:reportId" so "dues" is not read as a report id.
reportsRouter.get("/dues", async (req, res) => {
  res.json(await listReportDues(currentUser(res), projectId(req.params)));
});
reportsRouter.post("/dues", jsonBody, async (req, res) => {
  res.status(201).json(await addReportDue(currentUser(res), projectId(req.params), req.body, auditMeta(req)));
});
reportsRouter.post("/dues/:dueId/cancel", jsonBody, async (req, res) => {
  res.json(await cancelReportDue(currentUser(res), projectId(req.params), String(req.params.dueId), req.body, auditMeta(req)));
});

reportsRouter.get("/preview", async (req, res) => {
  res.json(await previewReport(currentUser(res), projectId(req.params), req.query));
});

// The PDF with the staff's edits, before anything is saved. POST because the edits can be long.
reportsRouter.post("/preview-pdf", jsonBody, async (req, res) => {
  const file = await previewReportPdf(currentUser(res), projectId(req.params), req.body);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});

reportsRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await generateReport(currentUser(res), projectId(req.params), req.body));
});

reportsRouter.get("/:reportId", async (req, res) => {
  res.json({ report: await getReport(currentUser(res), projectId(req.params), String(req.params.reportId)) });
});

reportsRouter.get("/:reportId/download", async (req, res) => {
  const format = reportFormatSchema.parse(req.query.format ?? "pdf");
  const file = await downloadReport(currentUser(res), projectId(req.params), String(req.params.reportId), format);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});

/** Mounted at /api/reports. Issuing a snapshot to the funder; partnership and admin only. */
export const reportIssueRouter = Router();
reportIssueRouter.use(requireSession);

reportIssueRouter.get("/dues", async (_req, res) => {
  res.json(await listReportWork(currentUser(res)));
});

reportIssueRouter.get("/:snapshotId/issue", async (req, res) => {
  res.json(await getIssueAudience(currentUser(res), String(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/issue", jsonBody, async (req, res) => {
  const result = await issueReport(currentUser(res), String(req.params.snapshotId));
  res.status(result.created ? 201 : 200).json(result);
});

reportIssueRouter.get("/:snapshotId/threads", async (req, res) => {
  res.json(await getStaffThreads(currentUser(res), String(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/replies", jsonBody, async (req, res) => {
  res.status(201).json(await replyToFunder(currentUser(res), String(req.params.snapshotId), req.body, auditMeta(req)));
});
