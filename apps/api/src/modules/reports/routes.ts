import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { z } from "zod";
import {
  MANAGER_ROLES, PARTNERSHIP_VIEW_ROLES, REPORT_ROLES, ROLES, grantReportCadenceParamsSchema, idSchema, pageQuerySchema,
  projectReportCadenceParamsSchema, reportFormatSchema, reportWorkflowQuerySchema,
} from "@nirman/shared";
import { currentUser, jsonBody, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertGrantCadenceAccess, getReportCadence, setReportCadence } from "./cadence";
import { advanceReport, draftReport, listReportWorkflow } from "./workflow";
import { addReportDue, cancelReportDue, listReportDues } from "./dues";
import { getStaffThreads, replyToFunder } from "@/modules/donor/feedback";
import { loadReportStatusGrid } from "./status-grid";
import { reportStatusGridWorkbook } from "./status-grid-excel";
import { getIssueAudience, issueReport } from "./issue";
import { downloadReport, generateReport, getReport, listReports, countReports, previewReport } from "./service";

const rawProjectId = (params: object) => (params as { id?: string }).id;
const projectId = (params: object) => idSchema.parse(rawProjectId(params));
const rawGrantId = (params: object) => String((params as { grantId?: string }).grantId);
const emptyQuery = z.strictObject({});

/** Mounted at /api/projects/:id/reports. */
export const reportsRouter = Router({ mergeParams: true });
reportsRouter.use(requireSession, requireProjectAccess);

reportsRouter.get("/", async (req, res) => {
  const page = parsePage(pageQuerySchema.strict().parse(req.query));
  const user = currentUser(res);
  const id = projectId(req.params);
  const [reports, total] = await Promise.all([listReports(user, id, page), countReports(user, id)]);
  res.json({ reports, page: pageInfo(page, total, reports.length) });
});

// The funder's expected reports. Declared before "/:reportId" so "dues" is not read as a report id.
reportsRouter.get("/dues", async (req, res) => {
  emptyQuery.parse(req.query);
  res.json(await listReportDues(currentUser(res), projectId(req.params)));
});
reportsRouter.post("/dues", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res.status(201).json(await addReportDue(currentUser(res), projectId(req.params), req.body, auditMeta(req)));
});
reportsRouter.post("/dues/:dueId/cancel", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res.json(await cancelReportDue(currentUser(res), projectId(req.params), String(req.params.dueId), req.body, auditMeta(req)));
});

reportsRouter.get("/cadence", async (req, res) => {
  emptyQuery.parse(req.query);
  const params = projectReportCadenceParamsSchema.parse({ projectId: rawProjectId(req.params) });
  res.json({ cadence: await getReportCadence(params) });
});
reportsRouter.put("/cadence", requireRoles(["partnership"]), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  const params = projectReportCadenceParamsSchema.parse({ projectId: rawProjectId(req.params) });
  res.json(await setReportCadence(currentUser(res), params, req.body, auditMeta(req)));
});

reportsRouter.get("/workflow", async (req, res) => {
  const { status } = reportWorkflowQuerySchema.parse(req.query);
  res.json({ reports: await listReportWorkflow(projectId(req.params), status) });
});
reportsRouter.post("/draft", requireRoles(["ops"]), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res.status(201).json(await draftReport(currentUser(res), projectId(req.params), req.body, auditMeta(req)));
});

reportsRouter.get("/preview", async (req, res) => {
  res.json(await previewReport(currentUser(res), projectId(req.params), req.query));
});

reportsRouter.post("/", requireRoles(REPORT_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res.status(201).json(await generateReport(currentUser(res), projectId(req.params), req.body));
});

reportsRouter.get("/:reportId", async (req, res) => {
  emptyQuery.parse(req.query);
  res.json({ report: await getReport(currentUser(res), projectId(req.params), String(req.params.reportId)) });
});

reportsRouter.get("/:reportId/download", async (req, res) => {
  const { format } = z.strictObject({ format: reportFormatSchema.default("pdf") }).parse(req.query);
  const file = await downloadReport(currentUser(res), projectId(req.params), String(req.params.reportId), format);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});

/** Mounted at /api/reports. Partnership issues reports and replies to funders. */
export const reportIssueRouter = Router();
reportIssueRouter.use(requireSession);

reportIssueRouter.get("/status-grid", requireRoles(ROLES), async (req, res) => {
  z.strictObject({}).parse(req.params);
  const { grid, format } = await loadReportStatusGrid(currentUser(res), req.query);
  res.setHeader("Cache-Control", "private, no-store");
  if (format === "xlsx") {
    const body = await reportStatusGridWorkbook(grid);
    res.attachment(`reports-status-${grid.fy}.xlsx`).send(body);
    return;
  }
  res.json(grid);
});

reportIssueRouter.post("/:snapshotId/submit", requireRoles(["ops"]), jsonBody, async (req, res) => {
  res.status(201).json(await advanceReport(currentUser(res), String(req.params.snapshotId), "submit", req.query, req.body, auditMeta(req)));
});
reportIssueRouter.post("/:snapshotId/finalise", requireRoles(["partnership"]), jsonBody, async (req, res) => {
  res.status(201).json(await advanceReport(currentUser(res), String(req.params.snapshotId), "finalise", req.query, req.body, auditMeta(req)));
});
reportIssueRouter.post("/:snapshotId/sent", requireRoles(["partnership"]), jsonBody, async (req, res) => {
  res.status(201).json(await advanceReport(currentUser(res), String(req.params.snapshotId), "sent", req.query, req.body, auditMeta(req)));
});

reportIssueRouter.get("/:snapshotId/issue", requireRoles(PARTNERSHIP_VIEW_ROLES), async (req, res) => {
  emptyQuery.parse(req.query);
  res.json(await getIssueAudience(currentUser(res), String(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/issue", requireRoles(REPORT_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  z.strictObject({}).parse(req.body ?? {});
  const result = await issueReport(currentUser(res), String(req.params.snapshotId), auditMeta(req));
  res.status(result.created ? 201 : 200).json(result);
});

reportIssueRouter.get("/:snapshotId/threads", requireRoles(PARTNERSHIP_VIEW_ROLES), async (req, res) => {
  emptyQuery.parse(req.query);
  res.json(await getStaffThreads(currentUser(res), String(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/replies", requireRoles(REPORT_ROLES), jsonBody, async (req, res) => {
  emptyQuery.parse(req.query);
  res.status(201).json(await replyToFunder(currentUser(res), String(req.params.snapshotId), req.body, auditMeta(req)));
});

/** Mounted at /api/grants/:grantId/report-cadence. Scope applies to every funded project. */
export const grantReportCadenceRouter = Router({ mergeParams: true });
grantReportCadenceRouter.use(requireSession, requireRoles(ROLES));
grantReportCadenceRouter.get("/", async (req, res) => {
  await assertGrantCadenceAccess(currentUser(res), rawGrantId(req.params));
  const params = grantReportCadenceParamsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  res.json({ cadence: await getReportCadence(params) });
});
grantReportCadenceRouter.put("/", requireRoles(["partnership"]), jsonBody, async (req, res) => {
  const user = currentUser(res);
  await assertGrantCadenceAccess(user, rawGrantId(req.params));
  const params = grantReportCadenceParamsSchema.parse(req.params);
  emptyQuery.parse(req.query);
  res.json(await setReportCadence(user, params, req.body, auditMeta(req)));
});
