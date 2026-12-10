import { Prisma, type KpiAggregation, type KpiType } from "@prisma/client";
import {
  idSchema,
  periodLabel,
  reportFormatSchema,
  toDateOnly,
  type DonorIndicator,
  type DonorOverview,
  type DonorProjectDetail,
  type DonorReportItem,
  type DonorTargetChange,
  type ReportData,
  type ReportMeta,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import type { PageRequest } from "@/lib/pagination";
import {
  AuthorizationError,
  assertDonor,
  assertDonorProject,
  type AuthenticatedUser,
  type DonorAccess,
} from "@/lib/permissions";
import { loadMoneyTotals } from "@/modules/money/service";
import { countableSubmissions, isMilestoneDone, summarizeApproved, type CountableSubmission } from "@/modules/progress/approved-data";
import { today as currentDate } from "@/modules/projects/today";
import { buildReportWorkbook } from "@/modules/reports/excel";
import { renderReportPdf } from "@/modules/reports/pdf";
import { loadImages } from "@/modules/reports/service";
import { createReadSasUrl } from "@/modules/storage/blob";

/*
 * The funder portal reads verified data only (approved, not replaced by a correction). Nothing
 * here returns a submission id, a review, a comment or a person's name.
 */

const dateOrNull = (date: Date | null | undefined) => (date ? toDateOnly(date) : null);
const latest = (dates: (Date | null | undefined)[]) =>
  dates.reduce<Date | null>((max, d) => (d && (!max || d > max) ? d : max), null);

function approvedOn(row: CountableSubmission): Date | null {
  return row.reviews[0]?.decidedAt ?? null;
}

/** A place name for a project from its sites, for example "Pune, Maharashtra". */
function locationOf(sites: { district: string | null; state: string | null }[]): string | null {
  const names = [...new Set(sites.map((s) => [s.district, s.state].filter(Boolean).join(", ")).filter(Boolean))];
  return names.length ? names.join(" · ") : null;
}

/** The indicator shown first: an outcome if there is one, then an output, then any. */
function leadOf<T extends { type: KpiType }>(kpis: T[]): T | null {
  return kpis.find((k) => k.type === "OUTCOME") ?? kpis.find((k) => k.type === "OUTPUT") ?? kpis[0] ?? null;
}

/** The verified submissions behind one KPI's figure: all for "adds up", the latest per site for "latest total". */
function contributing(countable: CountableSubmission[], kpiId: string, aggregation: KpiAggregation): CountableSubmission[] {
  const withKpi = countable.filter((row) => row.kpiValues.some((v) => v.kpiId === kpiId));
  if (aggregation === "INCREMENTAL") return withKpi;
  const seen = new Set<string>();
  return withKpi.filter((row) => {
    const sites = row.kpiValues.filter((v) => v.kpiId === kpiId).map((v) => v.siteId ?? "");
    const fresh = sites.some((site) => !seen.has(site));
    sites.forEach((site) => seen.add(site));
    return fresh;
  });
}

/** Verified figures for one project, as of today. */
async function verifiedProject(projectId: string, today: Date) {
  const [project, countable] = await Promise.all([
    prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        description: true,
        startDate: true,
        endDate: true,
        sites: { select: { district: true, state: true } },
        milestones: {
          orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }],
          select: { title: true, targetDate: true, activities: { where: { archivedAt: null }, select: { id: true } } },
        },
        kpis: {
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            unit: true,
            type: true,
            aggregation: true,
            commitments: { orderBy: { version: "asc" }, select: { version: true, targetValue: true, deadline: true, reason: true, createdAt: true } },
            planned: { where: { periodStart: { lte: today } }, orderBy: { periodStart: "desc" }, take: 1, select: { plannedValue: true } },
          },
        },
      },
    }),
    countableSubmissions(projectId),
  ]);
  const progress = summarizeApproved(countable, project.kpis);
  const consented = await prisma.evidence.groupBy({
    by: ["submissionId"],
    where: { submissionId: { in: countable.map((row) => row.id) }, consentForReports: true },
    _count: { _all: true },
  });
  const photoCounts = new Map(consented.map((row) => [row.submissionId, row._count._all]));

  const indicators: DonorIndicator[] = project.kpis.map((kpi) => {
    const behind = contributing(countable, kpi.id, kpi.aggregation);
    const target = kpi.commitments.at(-1)?.targetValue;
    return {
      id: kpi.id,
      name: kpi.name,
      unit: kpi.unit,
      aggregation: kpi.aggregation,
      achieved: (progress.achieved.get(kpi.id) ?? new Prisma.Decimal(0)).toString(),
      target: target?.toString() ?? null,
      planned: kpi.planned[0]?.plannedValue.toString() ?? null,
      provenance: {
        reportedOn: dateOrNull(latest(behind.map((row) => row.submittedAt))),
        verifiedOn: dateOrNull(latest(behind.map(approvedOn))),
        photoCount: behind.reduce((sum, row) => sum + (photoCounts.get(row.id) ?? 0), 0),
      },
    };
  });

  return {
    project,
    countable,
    indicators,
    lead: indicators.find((row) => row.id === leadOf(project.kpis)?.id) ?? null,
    activityStates: progress.activityStates,
    location: locationOf(project.sites),
    lastVerifiedOn: dateOrNull(latest(countable.map(approvedOn))),
  };
}

/** The partner's grants, the projects they fund and the lead verified figure for each. */
export async function getDonorOverview(user: AuthenticatedUser | null | undefined): Promise<DonorOverview> {
  const { access } = await assertDonor(user);
  const today = currentDate();
  const grants = await prisma.donorGrant.findMany({
    where: { id: { in: access.grantIds } },
    orderBy: [{ startDate: "desc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      currency: true,
      totalAmount: true,
      startDate: true,
      endDate: true,
      partnerId: true,
      funding: { orderBy: { createdAt: "asc" }, select: { projectId: true } },
    },
  });
  const financials = new Map(access.partners.map((p) => [p.id, p.canSeeFinancials]));
  const projectIds = [...new Set(grants.flatMap((g) => g.funding.map((f) => f.projectId)))];
  const figures = new Map(
    await Promise.all(projectIds.map(async (id) => [id, await verifiedProject(id, today)] as const))
  );

  const lastVerified = latest([...figures.values()].map((f) => (f.lastVerifiedOn ? new Date(f.lastVerifiedOn) : null)));
  return {
    partners: access.partners.map(({ id, name }) => ({ id, name })),
    grantCount: grants.length,
    projectCount: projectIds.length,
    lastVerifiedOn: dateOrNull(lastVerified),
    canSeeFinancials: access.partners.some((p) => p.canSeeFinancials),
    grants: grants.map((grant) => ({
      id: grant.id,
      title: grant.title,
      currency: grant.currency,
      amountCommitted: financials.get(grant.partnerId) ? grant.totalAmount.toFixed(2) : null,
      startDate: toDateOnly(grant.startDate),
      endDate: dateOrNull(grant.endDate),
      projects: grant.funding.map(({ projectId }) => {
        const f = figures.get(projectId)!;
        return { id: projectId, name: f.project.name, location: f.location, lead: f.lead, lastVerifiedOn: f.lastVerifiedOn };
      }),
    })),
  };
}

function targetChanges(kpis: Awaited<ReturnType<typeof verifiedProject>>["project"]["kpis"]): DonorTargetChange[] {
  return kpis.flatMap((kpi) =>
    kpi.commitments.slice(1).map((next, i) => {
      const before = kpi.commitments[i]!;
      return {
        kpiName: kpi.name,
        unit: kpi.unit,
        version: next.version,
        fromTarget: before.targetValue.toString(),
        toTarget: next.targetValue.toString(),
        fromDeadline: toDateOnly(before.deadline),
        toDeadline: toDateOnly(next.deadline),
        changedOn: toDateOnly(next.createdAt),
        reason: next.reason,
      };
    })
  ).sort((a, b) => b.changedOn.localeCompare(a.changedOn));
}

async function donorMoney(projectId: string, access: DonorAccess) {
  const totals = await loadMoneyTotals(projectId);
  const grantIds = new Set(access.grantIds);
  const mine = totals.grants.filter((g) => grantIds.has(g.grantId));
  const sum = (values: string[]) => values.reduce((t, v) => t.add(v), new Prisma.Decimal(0)).toFixed(2);
  return {
    currency: totals.currency,
    allocated: sum(mine.map((g) => g.allocated)),
    received: sum(mine.map((g) => g.received)),
    spent: totals.spent,
  };
}

/** One funded project: verified progress, milestones, consented photos and every target change. */
export async function getDonorProject(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<DonorProjectDetail> {
  const id = idSchema.parse(projectId);
  const { access, canSeeFinancials } = await assertDonorProject(user, id);
  const f = await verifiedProject(id, currentDate());

  const photos = await prisma.evidence.findMany({
    where: { submissionId: { in: f.countable.map((row) => row.id) }, consentForReports: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 24,
    select: {
      id: true,
      blobKey: true,
      createdAt: true,
      submission: { select: { periodStart: true, site: { select: { name: true } } } },
    },
  });

  return {
    id: f.project.id,
    name: f.project.name,
    description: f.project.description,
    location: f.location,
    startDate: toDateOnly(f.project.startDate),
    endDate: toDateOnly(f.project.endDate),
    lastVerifiedOn: f.lastVerifiedOn,
    indicators: f.indicators,
    milestones: f.project.milestones.map((m) => ({
      title: m.title,
      targetDate: toDateOnly(m.targetDate),
      done: isMilestoneDone(m.activities.map((a) => a.id), f.activityStates),
      activitiesCompleted: m.activities.filter((a) => f.activityStates.get(a.id) === "COMPLETED").length,
      activitiesTotal: m.activities.length,
    })),
    photos: await Promise.all(
      photos.map(async (p) => ({
        id: p.id,
        caption: [p.submission.site?.name, periodLabel(toDateOnly(p.submission.periodStart))].filter(Boolean).join(", "),
        date: toDateOnly(p.createdAt),
        url: (await createReadSasUrl(p.blobKey)).url,
      }))
    ),
    targetChanges: targetChanges(f.project.kpis),
    money: canSeeFinancials ? await donorMoney(id, access) : null,
  };
}

/** Issued report snapshots of the donor's projects, newest first. Unissued ones do not exist here. */
export async function countDonorReports(user: AuthenticatedUser | null | undefined): Promise<number> {
  const { access } = await assertDonor(user);
  return prisma.reportSnapshot.count({ where: { projectId: { in: [...access.projects.keys()] }, issue: { isNot: null } } });
}

export async function listDonorReports(user: AuthenticatedUser | null | undefined, page?: PageRequest): Promise<DonorReportItem[]> {
  const { access } = await assertDonor(user);
  const rows = await prisma.reportSnapshot.findMany({
    where: { projectId: { in: [...access.projects.keys()] }, issue: { isNot: null } },
    orderBy: [{ issue: { issuedAt: "desc" } }, { versionNo: "desc" }, { id: "desc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
    select: {
      id: true,
      projectId: true,
      versionNo: true,
      periodStart: true,
      periodEnd: true,
      project: { select: { name: true } },
      issue: { select: { issuedAt: true } },
    },
  });
  const ids = rows.map((row) => row.id);
  const partnerIds = access.partners.map((p) => p.id);
  const [acks, messages] = await Promise.all([
    prisma.reportAcknowledgement.findMany({
      where: { snapshotId: { in: ids }, partnerId: { in: partnerIds } },
      orderBy: { createdAt: "desc" },
      select: { snapshotId: true, createdAt: true },
    }),
    prisma.reportMessage.groupBy({
      by: ["snapshotId"],
      where: { snapshotId: { in: ids }, partnerId: { in: partnerIds } },
      _count: { _all: true },
    }),
  ]);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.project.name,
    acknowledgedAt: acks.find((a) => a.snapshotId === row.id)?.createdAt.toISOString() ?? null,
    messageCount: messages.find((m) => m.snapshotId === row.id)?._count._all ?? 0,
    versionNo: row.versionNo,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    issuedOn: toDateOnly(row.issue!.issuedAt),
  }));
}

/**
 * What a donor may see of a frozen report: only their own partner's funding rows, and no money
 * at all without financial access.
 */
function redactForDonor(data: ReportData, access: DonorAccess, canSeeFinancials: boolean): ReportData {
  const partnerNames = new Set(access.partners.map((p) => p.name));
  const funding = data.funding.filter((row) => partnerNames.has(row.partner));
  if (!canSeeFinancials) {
    return { ...data, money: undefined, funding: funding.map((row) => ({ ...row, grantTotal: "", allocated: "" })) };
  }
  if (!data.money) return { ...data, funding };

  const grantIds = new Set(access.grantIds);
  const grants = data.money.grants.filter((grant) => grantIds.has(grant.grantId));
  const received = grants.reduce((total, grant) => total.add(grant.received), new Prisma.Decimal(0));
  const money = {
    ...data.money,
    grants,
    received: received.toFixed(2),
    balance: received.sub(data.money.spent).toFixed(2),
  };
  return { ...data, funding, money };
}

/**
 * Download an issued snapshot. Drawn again from the frozen snapshot JSON (never from live data),
 * without staff names, and without money unless the contact may see it.
 */
export async function downloadDonorReport(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  formatInput: unknown
): Promise<{ fileName: string; contentType: string; body: Buffer }> {
  const { access } = await assertDonor(user);
  const row = await prisma.reportSnapshot.findUnique({
    where: { id: idSchema.parse(snapshotId) },
    select: { projectId: true, versionNo: true, periodStart: true, periodEnd: true, dataJson: true, issue: { select: { issuedAt: true } } },
  });
  const canSeeFinancials = row ? access.projects.get(row.projectId) : undefined;
  // Not found, not funded by their partner and not issued all look the same: 403.
  if (!row || !row.issue || canSeeFinancials === undefined) {
    throw new AuthorizationError("This report has not been shared with you.", 403);
  }
  const format = reportFormatSchema.parse(formatInput ?? "pdf");
  const data = redactForDonor(row.dataJson as unknown as ReportData, access, canSeeFinancials);
  const meta: ReportMeta = { versionNo: row.versionNo, generatedAt: row.issue.issuedAt.toISOString(), generatedByName: "" };
  const options = { hideMoney: !canSeeFinancials };
  const name = `${data.project.code}-report-${toDateOnly(row.periodStart)}-to-${toDateOnly(row.periodEnd)}-v${row.versionNo}`;
  if (format === "pdf") {
    return { fileName: `${name}.pdf`, contentType: "application/pdf", body: await renderReportPdf(data, meta, await loadImages(data), options) };
  }
  return {
    fileName: `${name}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: await buildReportWorkbook(data, meta, options),
  };
}
