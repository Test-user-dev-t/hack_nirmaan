import { Prisma } from "@prisma/client";
import { idSchema, isSectionHidden, reportFormatSchema, reportTables, toDateOnly, type ReportData, type ReportMeta } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, assertDonor, type AuthenticatedUser, type DonorAccess } from "@/lib/permissions";
import { buildReportWorkbook } from "@/modules/reports/excel";
import { renderReportPdf } from "@/modules/reports/pdf";
import { loadImages } from "@/modules/reports/service";
import { createReadSasUrl } from "@/modules/storage/blob";
import { getDonorThread } from "./feedback";
import { reportQuestionStatus } from "./report-status";

/** Match frozen funding rows to grant IDs before showing their amounts. Names can be shared. */
async function redactForDonor(projectId: string, data: ReportData, access: DonorAccess, canSeeFinancials: boolean): Promise<ReportData> {
  const grantsOnProject = await prisma.donorGrant.findMany({
    where: { funding: { some: { projectId } } },
    select: { id: true, title: true, partnerId: true, partner: { select: { name: true } } },
  });
  const contacts = new Map(access.partners.map((partner) => [partner.id, partner.canSeeFinancials]));
  const myGrants = new Map(grantsOnProject
    .filter(({ partnerId }) => contacts.has(partnerId))
    .map(({ id, partnerId }) => [id, contacts.get(partnerId) === true]));
  const funding = data.funding.flatMap((row) => {
    const candidates = data.money
      ? data.money.grants.filter((grant) =>
          grant.partnerName === row.partner && grant.title === row.grant && grant.allocated === row.allocated
        )
      // The oldest snapshots stored names only. Omit any row whose identity is ambiguous.
      : grantsOnProject.filter((grant) => grant.partner.name === row.partner && grant.title === row.grant)
        .map(({ id }) => ({ grantId: id }));
    const grant = candidates.length === 1 ? candidates[0] : undefined;
    if (!grant || !myGrants.has(grant.grantId)) return [];
    return [canSeeFinancials && myGrants.get(grant.grantId) ? row : { ...row, grantTotal: "", allocated: "" }];
  });
  const visible = { ...data, funding };
  if (data.edits?.sectionNotes) {
    const notes = { ...data.edits.sectionNotes };
    const allFundingVisible = canSeeFinancials && funding.length === data.funding.length && funding.every((row) => row.allocated !== "");
    if (!allFundingVisible) {
      delete notes.funding;
      delete notes.money;
      delete notes.spending;
    }
    visible.edits = { ...data.edits, sectionNotes: notes };
  }
  if (!canSeeFinancials || !data.money) return { ...visible, money: undefined };

  const grants = data.money.grants.filter((grant) => myGrants.get(grant.grantId));
  const received = grants.reduce((total, grant) => total.add(grant.received), new Prisma.Decimal(0));
  const money = {
    ...data.money,
    grants,
    received: received.toFixed(2),
    balance: received.sub(data.money.spent).toFixed(2),
  };
  return { ...visible, money };
}

async function issuedReport(user: AuthenticatedUser | null | undefined, snapshotId: string) {
  const { access } = await assertDonor(user);
  // Keep an unknown, unissued or inaccessible snapshot indistinguishable.
  const row = await prisma.reportSnapshot.findUnique({
    where: { id: snapshotId, projectId: { in: [...access.projects.keys()] }, issue: { isNot: null } },
    select: { projectId: true, versionNo: true, periodStart: true, periodEnd: true, dataJson: true, issue: { select: { issuedAt: true } } },
  });
  const canSeeFinancials = row ? access.projects.get(row.projectId) : undefined;
  if (!row || !row.issue || canSeeFinancials === undefined) {
    throw new AuthorizationError("This report has not been shared with you.", 403);
  }
  idSchema.parse(snapshotId);
  return {
    ...row,
    issuedAt: row.issue.issuedAt,
    data: await redactForDonor(row.projectId, row.dataJson as unknown as ReportData, access, canSeeFinancials),
    options: { hideMoney: !canSeeFinancials },
  };
}

/** Renderable sections of the redacted snapshot; internal storage keys remain in the API. */
export async function readDonorReport(user: AuthenticatedUser | null | undefined, snapshotId: string) {
  const { projectId, versionNo, issuedAt, data, options } = await issuedReport(user, snapshotId);
  const edits = data.edits;
  const [thread, photos] = await Promise.all([
    getDonorThread(user, snapshotId),
    isSectionHidden(data, "photos") ? [] : Promise.all(data.photos
      .filter((photo) => !edits?.hiddenPhotos?.includes(photo.evidenceId))
      .map(async (photo) => ({
        id: photo.evidenceId,
        caption: edits?.photoCaptions?.[photo.evidenceId] || "Project photo",
        url: (await createReadSasUrl(photo.blobKey)).url,
      }))),
  ]);
  const sections = reportTables(data, options).filter(({ key }) => !isSectionHidden(data, key)).map((table) => ({
    ...table,
    note: edits?.sectionNotes?.[table.key] ?? null,
  }));
  return {
    id: snapshotId,
    projectId,
    projectName: data.project.name,
    title: edits?.title || "Progress report",
    description: data.project.description,
    period: data.period,
    versionNo,
    issuedOn: toDateOnly(issuedAt),
    approvedSubmissions: data.approvedSubmissions,
    summary: edits?.summary ?? null,
    closing: edits?.closing ?? null,
    sections,
    kpiComments: isSectionHidden(data, "kpis") ? {} : edits?.kpiComments ?? {},
    photos: isSectionHidden(data, "photos") ? null : { items: photos, note: edits?.sectionNotes?.photos ?? null },
    questionStatus: reportQuestionStatus(thread.messages.at(-1)),
    thread,
  };
}

/** Re-draw the issued snapshot for this funder, with the same access rules as the reader. */
export async function downloadDonorReport(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  formatInput: unknown
): Promise<{ fileName: string; contentType: string; body: Buffer }> {
  const { versionNo, periodStart, periodEnd, issuedAt, data, options } = await issuedReport(user, snapshotId);
  const format = reportFormatSchema.parse(formatInput ?? "pdf");
  const meta: ReportMeta = { versionNo, generatedAt: issuedAt.toISOString(), generatedByName: "" };
  const name = `${data.project.code}-report-${toDateOnly(periodStart)}-to-${toDateOnly(periodEnd)}-v${versionNo}`;
  if (format === "pdf") {
    return { fileName: `${name}.pdf`, contentType: "application/pdf", body: await renderReportPdf(data, meta, await loadImages(data), options) };
  }
  return {
    fileName: `${name}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: await buildReportWorkbook(data, meta, options),
  };
}
