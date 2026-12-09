import { Prisma } from "@prisma/client";
import { canTransitionReport, type ReportStatus } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { lockReportProject } from "./project-lock";
import { toReportWorkflow } from "./service";

type ReportAction =
  | { status: "SUBMITTED" | "FINALISED" }
  | { status: "SENT"; sentToDonorAt: Date };

export async function transitionReport(
  actor: AuthenticatedUser,
  projectId: string,
  reportId: string,
  action: ReportAction,
  meta: AuditRequestMeta
) {
  const sentToDonorAt = action.status === "SENT" ? action.sentToDonorAt : null;
  if (sentToDonorAt && sentToDonorAt.getTime() > Date.now()) {
    throw new ApiError(400, "invalid_input", "The sent time cannot be in the future.");
  }

  return prisma.$transaction(async (tx) => {
    await lockReportProject(tx, projectId);
    const row = await tx.reportSnapshot.findFirst({ where: { id: reportId, projectId } });
    if (!row) throw new ApiError(404, "not_found", "Report not found.");
    const where = { projectId, periodStart: row.periodStart, periodEnd: row.periodEnd };
    const latest = await tx.reportSnapshot.findFirst({
      where,
      orderBy: { versionNo: "desc" },
      select: { id: true },
    });
    if (latest?.id !== row.id || !canTransitionReport(row.status, action.status)) {
      throw new ApiError(409, "conflict", "Choose the latest report version at the previous stage.");
    }
    const snapshot = await tx.reportSnapshot.create({
      data: {
        ...where,
        status: action.status,
        sentToDonorAt,
        versionNo: row.versionNo + 1,
        draftedById: row.draftedById,
        generatedById: row.generatedById,
        generatedAt: row.generatedAt,
        dataJson: row.dataJson ?? Prisma.JsonNull,
        pdfBlobKey: row.pdfBlobKey,
        templateVersion: row.templateVersion,
      },
    });
    const after = toReportWorkflow(snapshot);
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "report_snapshot",
      entityId: snapshot.id,
      action: action.status === "SUBMITTED" ? "submit" : "change",
      before: { ...toReportWorkflow(row) },
      after: { ...after, previousSnapshotId: row.id },
      ...meta,
    });
    return after;
  });
}

export function isShareableReport(status: ReportStatus): boolean {
  return status === "FINALISED" || status === "SENT";
}
