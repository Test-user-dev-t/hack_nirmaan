import type { PageRequest } from "@/lib/pagination";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  REPORT_TEMPLATE_VERSION,
  ROLES,
  idSchema,
  reportPeriodSchema,
  toDateOnly,
  type ReportData,
  type ReportDetail,
  type ReportFormat,
  type ReportListItem,
  type ReportMeta,
  type ReportStatus,
  type ReportWorkflowDto,
  type ReportPhoto,
  type ReportPreview,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { createReadSasUrl, deleteBlob, downloadBlob, uploadBlob } from "@/modules/storage/blob";
import { buildReportWorkbook } from "./excel";
import { renderReportPdf, type ReportImages } from "./pdf";
import { lockReportProject } from "./project-lock";
import { resolveReportData } from "./resolve";

const PDF_IMAGE_FORMATS: Record<string, "png" | "jpg"> = { "image/png": "png", "image/jpeg": "jpg" };

export async function withReadUrls(data: ReportData): Promise<ReportPhoto[]> {
  return Promise.all(
    data.photos.map(async (photo) => ({
      evidenceId: photo.evidenceId,
      fileName: photo.fileName,
      readUrl: (await createReadSasUrl(photo.blobKey)).url,
    }))
  );
}

export async function loadImages(data: ReportData): Promise<ReportImages> {
  const images: ReportImages = new Map();
  for (const photo of data.photos) {
    const format = PDF_IMAGE_FORMATS[photo.contentType];
    if (format) images.set(photo.evidenceId, { data: await downloadBlob(photo.blobKey), format });
  }
  return images;
}

/** Show what a report would contain, without saving anything. */
export async function previewReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<ReportPreview> {
  await assertProjectAccess(user, projectId, ROLES);
  const data = await resolveReportData(idSchema.parse(projectId), reportPeriodSchema.strict().parse(input));
  return { data, photos: await withReadUrls(data) };
}

/** Resolve approved data and freeze the draft and its PDF before handing it to Partnerships. */
export async function generateReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown,
  audit: AuditRequestMeta = {}
): Promise<ReportWorkflowDto> {
  const actor = await assertProjectAccess(user, projectId, ["ops"]);
  const id = idSchema.parse(projectId);
  const period = reportPeriodSchema.strict().parse(input);
  const where = { projectId: id, ...period };
  const latest = () => ({
    where,
    orderBy: { versionNo: "desc" as const },
    select: { versionNo: true, status: true, draftedById: true },
  });
  const previous = await prisma.reportSnapshot.findFirst(latest());
  if (previous?.status === "FINALISED" && previous.draftedById) {
    throw new ApiError(409, "conflict", "Mark this period’s finalised report as sent before starting another.");
  }
  const versionNo = (previous?.versionNo ?? 0) + 1;
  const data = await resolveReportData(id, period);
  const generatedAt = new Date();
  const meta: ReportMeta = { versionNo, generatedAt: generatedAt.toISOString(), generatedByName: actor.name };
  const pdfBlobKey = `reports/${id}/${randomUUID()}.pdf`;
  const pdf = await renderReportPdf(data, meta, await loadImages(data));
  await uploadBlob(pdfBlobKey, pdf, "application/pdf");
  try {
    return await prisma.$transaction(async (tx) => {
      await lockReportProject(tx, id);
      const current = await tx.reportSnapshot.findFirst(latest());
      if (current?.versionNo !== previous?.versionNo) {
        throw new ApiError(409, "conflict", "This period's report changed. Refresh and try again.");
      }
      const snapshot = await tx.reportSnapshot.create({
        data: {
          ...where,
          versionNo,
          dataJson: data as unknown as Prisma.InputJsonValue,
          templateVersion: REPORT_TEMPLATE_VERSION,
          pdfBlobKey,
          generatedById: actor.id,
          generatedAt,
          status: "DRAFT",
          draftedById: actor.id,
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "report_snapshot",
        entityId: snapshot.id,
        action: "generate",
        after: { ...toReportWorkflow(snapshot), pdfBlobKey },
        ...audit,
      });
      return toReportWorkflow(snapshot);
    });
  } catch (error) {
    await deleteBlob(pdfBlobKey);
    throw error;
  }
}

export function toReportWorkflow(row: Omit<ReportWorkflowDto, "periodStart" | "periodEnd" | "generatedAt" | "sentToDonorAt"> & {
  periodStart: Date;
  periodEnd: Date;
  generatedAt: Date;
  sentToDonorAt: Date | null;
}): ReportWorkflowDto {
  return {
    id: row.id,
    projectId: row.projectId,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    versionNo: row.versionNo,
    status: row.status,
    draftedById: row.draftedById,
    generatedAt: row.generatedAt.toISOString(),
    generatedById: row.generatedById,
    sentToDonorAt: row.sentToDonorAt?.toISOString() ?? null,
  };
}

const listSelect = {
  id: true,
  projectId: true,
  status: true,
  draftedById: true,
  generatedById: true,
  sentToDonorAt: true,
  periodStart: true,
  periodEnd: true,
  versionNo: true,
  generatedAt: true,
  generatedBy: { select: { name: true } },
  issue: { select: { issuedAt: true, issuedBy: { select: { name: true } } } },
} satisfies Prisma.ReportSnapshotSelect;

function toListItem(row: Prisma.ReportSnapshotGetPayload<{ select: typeof listSelect }>): ReportListItem & ReportWorkflowDto {
  return {
    ...toReportWorkflow(row),
    generatedByName: row.generatedBy.name,
    generatedAt: row.generatedAt.toISOString(),
    issue: row.issue ? { issuedAt: row.issue.issuedAt.toISOString(), issuedByName: row.issue.issuedBy.name } : null,
  };
}

/** Status-filtered lists are work queues, so an older stage disappears after a transition. */
async function reportScope(projectId: string, status?: ReportStatus): Promise<Prisma.ReportSnapshotWhereInput> {
  const id = idSchema.parse(projectId);
  if (!status) return { projectId: id };
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM (
      SELECT DISTINCT ON ("periodStart", "periodEnd") id, status
      FROM "report_snapshot"
      WHERE "projectId" = ${id}
      ORDER BY "periodStart", "periodEnd", "versionNo" DESC
    ) AS latest
    WHERE status = ${status}::"ReportStatus"
  `;
  return { projectId: id, id: { in: rows.map((row) => row.id) } };
}

/** Every generated report of a project, newest first. All members may read them. */
export async function countReports(user: AuthenticatedUser | null | undefined, projectId: string, status?: ReportStatus): Promise<number> {
  await assertProjectAccess(user, projectId, ROLES);
  return prisma.reportSnapshot.count({ where: await reportScope(projectId, status) });
}

export async function listReports(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  page?: PageRequest,
  status?: ReportStatus
): Promise<(ReportListItem & ReportWorkflowDto)[]> {
  await assertProjectAccess(user, projectId, ROLES);
  const rows = await prisma.reportSnapshot.findMany({
    where: await reportScope(projectId, status),
    orderBy: [{ generatedAt: "desc" }, { versionNo: "desc" }, { id: "desc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
    select: listSelect,
  });
  return rows.map(toListItem);
}

async function loadSnapshot(user: AuthenticatedUser | null | undefined, projectId: string, reportId: string) {
  await assertProjectAccess(user, projectId, ROLES);
  const row = await prisma.reportSnapshot.findFirst({
    where: { id: idSchema.parse(reportId), projectId: idSchema.parse(projectId) },
    select: { ...listSelect, dataJson: true, pdfBlobKey: true },
  });
  if (!row) throw new ApiError(404, "not_found", "Report not found.");
  return { item: toListItem(row), data: row.dataJson as unknown as ReportData, pdfBlobKey: row.pdfBlobKey };
}

export async function getReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  reportId: string
): Promise<ReportDetail & ReportWorkflowDto> {
  const { item, data } = await loadSnapshot(user, projectId, reportId);
  return { ...item, data, photos: await withReadUrls(data) };
}

/** The stored PDF, or an Excel file built from the stored snapshot JSON. */
export async function downloadReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  reportId: string,
  format: ReportFormat
): Promise<{ fileName: string; contentType: string; body: Buffer }> {
  const { item, data, pdfBlobKey } = await loadSnapshot(user, projectId, reportId);
  const name = `${data.project.code}-report-${item.periodStart}-to-${item.periodEnd}-v${item.versionNo}`;
  if (format === "pdf") {
    return { fileName: `${name}.pdf`, contentType: "application/pdf", body: await downloadBlob(pdfBlobKey) };
  }
  // Every transition preserves the original PDF and its document revision.
  const source = await prisma.reportSnapshot.findFirstOrThrow({
    where: { projectId: item.projectId, pdfBlobKey },
    orderBy: { versionNo: "asc" },
    select: { versionNo: true },
  });
  const meta: ReportMeta = { versionNo: source.versionNo, generatedAt: item.generatedAt, generatedByName: item.generatedByName };
  return {
    fileName: `${name}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: await buildReportWorkbook(data, meta),
  };
}
