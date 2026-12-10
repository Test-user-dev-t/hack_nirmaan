import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Router, type RequestHandler } from "express";
import { ADMIN_ROLES } from "@nirman/shared";
import { currentUser, requireSession } from "@/http/middleware";
import { assertHasRole } from "@/lib/permissions";
import { auditExportQuery, exportAuditRows, listAuditLogs } from "./service";

const requireAdmin: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  next();
};

/** Mounted at /api/audit. Admin only: read-only governance audit trail. */
export const auditRouter = Router();
auditRouter.use(requireSession, requireAdmin);

auditRouter.get("/", async (req, res) => {
  res.json(await listAuditLogs(currentUser(res), req.query));
});

auditRouter.get("/export.csv", async (req, res) => {
  const filters = auditExportQuery.parse(req.query);
  res.set("Cache-Control", "no-store");
  res.attachment("audit-log.csv").type("text/csv; charset=utf-8");
  await pipeline(Readable.from(exportAuditRows(filters)), res);
});
