import type { PageRequest } from "@/lib/pagination";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  REPORT_ROLES,
  PARTNERSHIP_VIEW_ROLES,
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
  type ReportPhoto,
  type ReportPreview,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { createReadSasUrl, deleteBlob, downloadBlob, uploadBlob } from "@/modules/storage/blob";
import { buildReportWorkbook } from "./excel";
import { renderReportPdf, type ReportImages } from "./pdf";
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
  await assertProjectAccess(user, projectId, PARTNERSHIP_VIEW_ROLES);
  const data = await resolveReportData(idSchema.parse(projectId), reportPeriodSchema.parse(input));
  return { data, photos: await withReadUrls(data) };
}

/**
 * Freeze a report: resolve approved data, draw the PDF, store it in Blob and write an
 * immutable snapshot with the next version number for this project and period.
 */
export async function generateReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string; versionNo: number }> {
  const actor = await assertProjectAccess(user, projectId, REPORT_ROLES);
  const id = idSchema.parse(projectId);
  const period = reportPeriodSchema.parse(input);
  const managed = await prisma.project.findFirst({
    where: {
      id,
      OR: [
        { reportCadence: { isNot: null } },
        { funding: { some: { grant: { reportCadence: { isNot: null } } } } },
        { reportSnapshots: { some: { draftedById: { not: null } } } },
      ],
    },
    select: { id: true },
  });
  if (managed) throw new ApiError(409, "conflict", "Use the Operations draft workflow for this project's reports.");
  const data = await resolveReportData(id, period);
  const where = { projectId: id, ...period };
  const generatedAt = new Date();
  const images = await loadImages(data);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const last = await prisma.reportSnapshot.aggregate({ where, _max: { versionNo: true } });
    const versionNo = (last._max.versionNo ?? 0) + 1;
    const meta: ReportMeta = { versionNo, generatedAt: generatedAt.toISOString(), generatedByName: actor.name };
    const pdfBlobKey = `reports/${id}/${randomUUID()}.pdf`;
    await uploadBlob(pdfBlobKey, await renderReportPdf(data, meta, images), "application/pdf");
    try {
      return await prisma.$transaction(async (tx) => {
        const snapshot = await tx.reportSnapshot.create({
          data: {
            ...where,
            versionNo,
            dataJson: data as unknown as Prisma.InputJsonValue,
            templateVersion: REPORT_TEMPLATE_VERSION,
            pdfBlobKey,
            generatedById: actor.id,
            generatedAt,
          },
        });
        await writeAudit(tx, {
          actorId: actor.id,
          entityType: "report_snapshot",
          entityId: snapshot.id,
          action: "generate",
          after: { projectId: id, periodStart: data.period.start, periodEnd: data.period.end, versionNo, pdfBlobKey },
        });
        return { id: snapshot.id, versionNo };
      });
    } catch (error) {
      await deleteBlob(pdfBlobKey);
      // Someone generated the same period at the same moment: take the next number.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  throw new ApiError(409, "conflict", "Another report was generated at the same time. Try again.");
}

const listSelect = {
  id: true,
  periodStart: true,
  periodEnd: true,
  versionNo: true,
  generatedAt: true,
  generatedBy: { select: { name: true } },
  issue: { select: { issuedAt: true, issuedBy: { select: { name: true } } } },
} satisfies Prisma.ReportSnapshotSelect;

function toListItem(row: Prisma.ReportSnapshotGetPayload<{ select: typeof listSelect }>): ReportListItem {
  return {
    id: row.id,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    versionNo: row.versionNo,
    generatedByName: row.generatedBy.name,
    generatedAt: row.generatedAt.toISOString(),
    issue: row.issue ? { issuedAt: row.issue.issuedAt.toISOString(), issuedByName: row.issue.issuedBy.name } : null,
  };
}

/** Every generated report of a project, newest first. All members may read them. */
export async function countReports(user: AuthenticatedUser | null | undefined, projectId: string): Promise<number> {
  await assertProjectAccess(user, projectId, ROLES);
  return prisma.reportSnapshot.count({ where: { projectId: idSchema.parse(projectId), status: { in: ["FINALISED", "SENT"] } } });
}

export async function listReports(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  page?: PageRequest
): Promise<ReportListItem[]> {
  await assertProjectAccess(user, projectId, ROLES);
  const rows = await prisma.reportSnapshot.findMany({
    where: { projectId: idSchema.parse(projectId), status: { in: ["FINALISED", "SENT"] } },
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
    select: { ...listSelect, dataJson: true, pdfBlobKey: true, status: true },
  });
  if (!row) throw new ApiError(404, "not_found", "Report not found.");
  return { item: toListItem(row), data: row.dataJson as unknown as ReportData, pdfBlobKey: row.pdfBlobKey, status: row.status };
}

export async function getReport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  reportId: string
): Promise<ReportDetail> {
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
  const { item, data, pdfBlobKey, status } = await loadSnapshot(user, projectId, reportId);
  if (!pdfBlobKey) throw new ApiError(409, "conflict", "Finalise this report before downloading it.");
  // The sent row reuses the finalised export. Match its filename and workbook metadata.
  const finalised = status === "SENT" ? await prisma.reportSnapshot.findFirst({
    where: { projectId, pdfBlobKey, status: "FINALISED", versionNo: { lt: item.versionNo } },
    select: listSelect,
  }) : null;
  const document = finalised ? toListItem(finalised) : item;
  const name = `${data.project.code}-report-${item.periodStart}-to-${item.periodEnd}-v${document.versionNo}`;
  if (format === "pdf") {
    return { fileName: `${name}.pdf`, contentType: "application/pdf", body: await downloadBlob(pdfBlobKey) };
  }
  const meta: ReportMeta = { versionNo: document.versionNo, generatedAt: document.generatedAt, generatedByName: document.generatedByName };
  return {
    fileName: `${name}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: await buildReportWorkbook(data, meta),
  };
}
