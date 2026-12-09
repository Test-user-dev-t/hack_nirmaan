import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ROLES, idSchema, markReportSentSchema, reportFormatSchema, reportWorkflowListQuerySchema,
  setReportCadenceSchema, type Role,
} from "@nirman/shared";
import { currentUser, emptyInput, jsonBody, optionalJsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { pageInfo, parsePage } from "@/lib/pagination";
import { assertHasRole, assertProjectAccess } from "@/lib/permissions";
import { getStaffThreads, replyToFunder } from "@/modules/donor/feedback";
import { assertGrantCadenceAccess, getGrantCadence, getProjectCadence, setGrantCadence, setProjectCadence } from "./cadence";
import { addReportDue, cancelReportDue, listReportDues } from "./dues";
import { getIssueAudience, issuableSnapshot, issueReport } from "./issue";
import { countReports, downloadReport, generateReport, getReport, listReports, previewReport } from "./service";
import { transitionReport } from "./workflow";

function projectRole(roles: readonly Role[]): RequestHandler {
  return async (req, res, next) => {
    await assertProjectAccess(currentUser(res), String(req.params.id), roles);
    next();
  };
}

const staff = projectRole(ROLES);
const ops = projectRole(["ops"]);
const partnership = projectRole(["partnership"]);
const downloadQuery = z.strictObject({ format: reportFormatSchema.default("pdf") });

/** Mounted at /api/projects/:id/reports. */
export const reportsRouter = Router({ mergeParams: true });
reportsRouter.use(requireSession);

reportsRouter.get("/", staff, async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const query = reportWorkflowListQuerySchema.parse(req.query);
  const page = parsePage(query);
  const user = currentUser(res);
  const [reports, total] = await Promise.all([listReports(user, id, page, query.status), countReports(user, id, query.status)]);
  res.json({ reports, page: pageInfo(page, total, reports.length) });
});

reportsRouter.get("/cadence", staff, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await getProjectCadence(idSchema.parse(req.params.id)));
});

reportsRouter.put("/cadence", partnership, jsonBody, async (req, res) => {
  const id = idSchema.parse(req.params.id);
  emptyInput.parse(req.query);
  const { cadence } = setReportCadenceSchema.parse(req.body);
  res.json(await setProjectCadence(currentUser(res), id, cadence, auditMeta(req)));
});

// Declared before "/:reportId" so "dues" is not read as a report id.
reportsRouter.get("/dues", staff, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await listReportDues(currentUser(res), idSchema.parse(req.params.id)));
});

reportsRouter.post("/dues", partnership, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await addReportDue(currentUser(res), idSchema.parse(req.params.id), req.body, auditMeta(req)));
});

reportsRouter.post("/dues/:dueId/cancel", partnership, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await cancelReportDue(currentUser(res), idSchema.parse(req.params.id), idSchema.parse(req.params.dueId), req.body, auditMeta(req)));
});

reportsRouter.get("/preview", staff, async (req, res) => {
  res.json(await previewReport(currentUser(res), idSchema.parse(req.params.id), req.query));
});

reportsRouter.post("/", ops, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await generateReport(currentUser(res), idSchema.parse(req.params.id), req.body, auditMeta(req)));
});

reportsRouter.get("/:reportId", staff, async (req, res) => {
  emptyInput.parse(req.query);
  res.json({ report: await getReport(currentUser(res), idSchema.parse(req.params.id), idSchema.parse(req.params.reportId)) });
});

reportsRouter.get("/:reportId/download", staff, async (req, res) => {
  const { format } = downloadQuery.parse(req.query);
  const file = await downloadReport(currentUser(res), idSchema.parse(req.params.id), idSchema.parse(req.params.reportId), format);
  res.setHeader("Content-Type", file.contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${file.fileName.replace(/[^\w.-]/g, "_")}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(file.body);
});

function advance(status: "SUBMITTED" | "FINALISED"): RequestHandler {
  return async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const reportId = idSchema.parse(req.params.reportId);
    emptyInput.parse(req.query);
    emptyInput.parse(req.body ?? {});
    res.status(201).json(await transitionReport(currentUser(res), id, reportId, { status }, auditMeta(req)));
  };
}

reportsRouter.post("/:reportId/submit", ops, optionalJsonBody, advance("SUBMITTED"));
reportsRouter.post("/:reportId/finalise", partnership, optionalJsonBody, advance("FINALISED"));
reportsRouter.post("/:reportId/sent", partnership, jsonBody, async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const reportId = idSchema.parse(req.params.reportId);
  emptyInput.parse(req.query);
  const { sentToDonorAt } = markReportSentSchema.parse(req.body);
  res.status(201).json(await transitionReport(currentUser(res), id, reportId, { status: "SENT", sentToDonorAt }, auditMeta(req)));
});

function snapshotRole(roles: readonly Role[]): RequestHandler {
  return async (req, res, next) => {
    await issuableSnapshot(currentUser(res), String(req.params.snapshotId), roles);
    next();
  };
}

/** Mounted at /api/reports. Portal publication is separate from recording external delivery. */
export const reportIssueRouter = Router();
reportIssueRouter.use(requireSession);

const portalReaders = snapshotRole(["admin", "partnership"]);
const portalWriters = snapshotRole(["partnership"]);

reportIssueRouter.get("/:snapshotId/issue", portalReaders, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await getIssueAudience(currentUser(res), idSchema.parse(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/issue", portalWriters, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  emptyInput.parse(req.body ?? {});
  const result = await issueReport(currentUser(res), idSchema.parse(req.params.snapshotId), auditMeta(req));
  res.status(result.created ? 201 : 200).json(result);
});

reportIssueRouter.get("/:snapshotId/threads", portalReaders, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await getStaffThreads(currentUser(res), idSchema.parse(req.params.snapshotId)));
});

reportIssueRouter.post("/:snapshotId/replies", portalWriters, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.status(201).json(await replyToFunder(currentUser(res), idSchema.parse(req.params.snapshotId), req.body, auditMeta(req)));
});

/** Mounted at /api/grants/:grantId/report-cadence. */
export const grantCadenceRouter = Router({ mergeParams: true });

function grantRole(write: boolean): RequestHandler {
  return async (req, res, next) => {
    const actor = currentUser(res);
    assertHasRole(actor, write ? ["partnership"] : ROLES);
    await assertGrantCadenceAccess(actor, String(req.params.grantId), write);
    next();
  };
}

grantCadenceRouter.get("/", requireSession, grantRole(false), async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await getGrantCadence(idSchema.parse(req.params.grantId)));
});

grantCadenceRouter.put("/", requireSession, grantRole(true), jsonBody, async (req, res) => {
  const grantId = idSchema.parse(req.params.grantId);
  emptyInput.parse(req.query);
  const { cadence } = setReportCadenceSchema.parse(req.body);
  res.json(await setGrantCadence(currentUser(res), grantId, cadence, auditMeta(req)));
});
