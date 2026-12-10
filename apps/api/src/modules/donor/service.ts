import { Prisma, type KpiAggregation, type KpiType } from "@prisma/client";
import {
  idSchema,
  periodLabel,
  toDateOnly,
  type DonorIndicator,
  type DonorOverview,
  type DonorProjectRow,
  type DonorProjectDetail,
  type DonorReportItem,
  type DonorTargetChange,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, type PageRequest } from "@/lib/pagination";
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
import { createReadSasUrl } from "@/modules/storage/blob";
import { reportQuestionStatus } from "./report-status";

/*
 * Live verified progress excludes unapproved updates and updates replaced by an approved correction.
 */

const dateOrNull = (date: Date | null | undefined) => (date ? toDateOnly(date) : null);
const latest = (dates: (Date | null | undefined)[]) =>
  dates.reduce<Date | null>((max, d) => (d && (!max || d > max) ? d : max), null);

type PortalIndicator = DonorIndicator & { type: KpiType; percentOfTarget: number | null };
type PortalReport = DonorReportItem & { questionStatus: ReturnType<typeof reportQuestionStatus> };
type PortalOverview = DonorOverview & {
  projects: (DonorProjectRow & {
    indicators: PortalIndicator[];
    latestReport: PortalReport | null;
    grants: Pick<DonorOverview["grants"][number], "id" | "title" | "currency" | "amountCommitted">[];
  })[];
  reportActions: PortalReport[];
};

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

  const indicators: PortalIndicator[] = project.kpis.map((kpi) => {
    const behind = contributing(countable, kpi.id, kpi.aggregation);
    const target = kpi.commitments.at(-1)?.targetValue;
    const achieved = progress.achieved.get(kpi.id) ?? new Prisma.Decimal(0);
    return {
      id: kpi.id,
      type: kpi.type,
      percentOfTarget: target?.gt(0) ? achieved.div(target).mul(100).toDecimalPlaces(1).toNumber() : null,
      name: kpi.name,
      unit: kpi.unit,
      aggregation: kpi.aggregation,
      achieved: achieved.toString(),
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

/** Funded projects, their verified figures, and issued reports that need attention. */
export async function getDonorOverview(user: AuthenticatedUser | null | undefined): Promise<PortalOverview> {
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
  const [projectFigures, reports] = await Promise.all([
    Promise.all(projectIds.map(async (id) => [id, await verifiedProject(id, today)] as const)),
    listDonorReports(access, { projectId: { in: projectIds }, issue: { isNot: null } }),
  ]);
  const figures = new Map(projectFigures);
  const latestReports = new Map<string, PortalReport>();
  for (const report of reports) {
    if (!latestReports.has(report.projectId)) latestReports.set(report.projectId, report);
  }
  const grantSummary = (grant: (typeof grants)[number]) => ({
    id: grant.id,
    title: grant.title,
    currency: grant.currency,
    amountCommitted: financials.get(grant.partnerId) ? grant.totalAmount.toFixed(2) : null,
  });

  const lastVerified = latest([...figures.values()].map((f) => (f.lastVerifiedOn ? new Date(f.lastVerifiedOn) : null)));
  return {
    partners: access.partners.map(({ id, name }) => ({ id, name })),
    grantCount: grants.length,
    projectCount: projectIds.length,
    lastVerifiedOn: dateOrNull(lastVerified),
    canSeeFinancials: access.partners.some((p) => p.canSeeFinancials),
    reportActions: reports.filter((report) => !report.acknowledgedAt || report.questionStatus === "reply_available"),
    projects: projectFigures.map(([id, f]) => ({
      id,
      name: f.project.name,
      location: f.location,
      lastVerifiedOn: f.lastVerifiedOn,
      lead: f.lead,
      indicators: f.indicators,
      latestReport: latestReports.get(id) ?? null,
      grants: grants.filter((grant) => grant.funding.some((row) => row.projectId === id)).map(grantSummary),
    })),
    grants: grants.map((grant) => ({
      ...grantSummary(grant),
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

async function donorMoney(projectId: string, access: DonorAccess, countable: CountableSubmission[]) {
  const [totals, expenses, financialGrants] = await Promise.all([
    loadMoneyTotals(projectId),
    prisma.expenseEntry.findMany({
      where: {
        projectId,
        supersededBy: null,
        OR: [{ submissionId: null }, { submissionId: { in: countable.map(({ id }) => id) } }],
      },
      select: {
        amount: true,
        checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true } },
      },
    }),
    prisma.donorGrant.findMany({
      where: {
        partnerId: { in: access.partners.filter((p) => p.canSeeFinancials).map((p) => p.id) },
        funding: { some: { projectId } },
      },
      select: { id: true },
    }),
  ]);
  const grantIds = new Set(financialGrants.map((grant) => grant.id));
  const mine = totals.grants.filter((g) => grantIds.has(g.grantId));
  const sum = (values: string[]) => values.reduce((t, v) => t.add(v), new Prisma.Decimal(0)).toFixed(2);
  return {
    currency: totals.currency,
    allocated: sum(mine.map((g) => g.allocated)),
    received: sum(mine.map((g) => g.received)),
    spent: sum(expenses.filter(({ checks }) => checks[0]?.decision === "VERIFIED").map(({ amount }) => amount.toString())),
  };
}

/** One funded project: verified progress, milestones, consented photos and every target change. */
export async function getDonorProject(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<DonorProjectDetail & { indicators: PortalIndicator[] }> {
  const { access, canSeeFinancials } = await assertDonorProject(user, projectId);
  const id = idSchema.parse(projectId);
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
    money: canSeeFinancials ? await donorMoney(id, access, f.countable) : null,
  };
}

/** Issued reports only, with the acknowledgement and status of the same thread the reader opens. */
async function listDonorReports(
  access: DonorAccess,
  where: Prisma.ReportSnapshotWhereInput,
  page?: PageRequest,
): Promise<PortalReport[]> {
  const partnerIds = access.partners.map((p) => p.id);
  const rows = await prisma.reportSnapshot.findMany({
    where,
    orderBy: [{ issue: { issuedAt: "desc" } }, { versionNo: "desc" }, { id: "desc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
    select: {
      id: true,
      projectId: true,
      versionNo: true,
      periodStart: true,
      periodEnd: true,
      project: { select: { name: true, funding: { select: { grant: { select: { partnerId: true } } } } } },
      issue: { select: { issuedAt: true } },
    },
  });
  const partnersByProject = new Map(rows.map(({ projectId, project }) => {
    const funders = new Set(project.funding.map(({ grant }) => grant.partnerId));
    return [projectId, partnerIds.find((id) => funders.has(id))];
  }));
  const ids = rows.map((row) => row.id);
  const scope = { snapshotId: { in: ids }, partnerId: { in: partnerIds } };
  const [acks, latestMessages, counts] = await Promise.all([
    prisma.reportAcknowledgement.findMany({
      where: scope,
      orderBy: { createdAt: "desc" },
      distinct: ["snapshotId", "partnerId"],
      select: { snapshotId: true, partnerId: true, createdAt: true },
    }),
    prisma.reportMessage.findMany({
      where: scope,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["snapshotId", "partnerId"],
      select: { snapshotId: true, partnerId: true, fromFunder: true },
    }),
    prisma.reportMessage.groupBy({ by: ["snapshotId", "partnerId"], where: scope, _count: { _all: true } }),
  ]);
  const byThread = <T extends { snapshotId: string; partnerId: string }>(items: T[]) =>
    new Map(items.map((item) => [`${item.snapshotId}:${item.partnerId}`, item]));
  const acknowledgements = byThread(acks);
  const statuses = byThread(latestMessages);
  const messageCounts = byThread(counts);
  return rows.map((row) => {
    const key = `${row.id}:${partnersByProject.get(row.projectId)}`;
    return {
      id: row.id,
      projectId: row.projectId,
      projectName: row.project.name,
      acknowledgedAt: acknowledgements.get(key)?.createdAt.toISOString() ?? null,
      messageCount: messageCounts.get(key)?._count._all ?? 0,
      questionStatus: reportQuestionStatus(statuses.get(key)),
      versionNo: row.versionNo,
      periodStart: toDateOnly(row.periodStart),
      periodEnd: toDateOnly(row.periodEnd),
      issuedOn: toDateOnly(row.issue!.issuedAt),
    };
  });
}

export async function getDonorReports(user: AuthenticatedUser | null | undefined, projectId: unknown, query: unknown) {
  const { access } = await assertDonor(user);
  if (projectId !== undefined && (typeof projectId !== "string" || !access.projects.has(projectId))) {
    throw new AuthorizationError("This project has not been shared with you.", 403);
  }
  const page = parsePage(query);
  const projectScope = projectId === undefined ? { in: [...access.projects.keys()] } : idSchema.parse(projectId);
  const where = { projectId: projectScope, issue: { isNot: null } };
  const [reports, total] = await Promise.all([listDonorReports(access, where, page), prisma.reportSnapshot.count({ where })]);
  return { reports, page: pageInfo(page, total, reports.length) };
}
