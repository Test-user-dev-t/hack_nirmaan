import { Prisma } from "@prisma/client";
import {
  AGGREGATION_RULE_TEXT,
  REPORT_TEMPLATE_VERSION,
  toDateOnly,
  type MilestoneReportStatus,
  type ReportData,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { loadMoneyTotals } from "@/modules/money/service";
import { countableSubmissions, summarizeApproved } from "@/modules/progress/approved-data";

export interface ReportPeriod {
  periodStart: Date;
  periodEnd: Date;
}

function milestoneStatus(done: boolean, targetDate: Date, periodEnd: Date): MilestoneReportStatus {
  if (done) return "done";
  return targetDate.getTime() < periodEnd.getTime() ? "overdue" : "not_due";
}

/**
 * Resolve a donor report from approved data only.
 * "To date" uses every approved submission whose period ends by the report's end;
 * "this period", notes and photos use only those that lie inside the report period.
 */
export async function resolveReportData(projectId: string, period: ReportPeriod): Promise<ReportData> {
  const start = period.periodStart;
  const end = period.periodEnd;

  const [project, countable, money] = await Promise.all([
    prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        funding: { include: { grant: { include: { partner: true } } }, orderBy: { createdAt: "asc" } },
        milestones: {
          orderBy: [{ targetDate: "asc" }, { sortOrder: "asc" }],
          include: { activities: { where: { archivedAt: null }, select: { id: true } } },
        },
        kpis: {
          orderBy: { name: "asc" },
          include: { commitments: { orderBy: { version: "desc" }, take: 1 } },
        },
      },
    }),
    countableSubmissions(projectId, end),
    loadMoneyTotals(projectId, end, start),
  ]);

  const inPeriod = countable.filter((row) => row.periodStart.getTime() >= start.getTime());
  const toDate = summarizeApproved(countable, project.kpis);
  const thisPeriod = summarizeApproved(inPeriod, project.kpis);
  const reported = new Set(inPeriod.flatMap((row) => row.kpiValues.map((value) => value.kpiId)));

  const photos = await prisma.evidence.findMany({
    where: { submissionId: { in: inPeriod.map((row) => row.id) }, consentForReports: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return {
    templateVersion: REPORT_TEMPLATE_VERSION,
    project: {
      code: project.code,
      name: project.name,
      description: project.description,
      startDate: toDateOnly(project.startDate),
      endDate: toDateOnly(project.endDate),
    },
    period: { start: toDateOnly(start), end: toDateOnly(end) },
    funding: project.funding.map((row) => ({
      partner: row.grant.partner.name,
      grant: row.grant.title,
      currency: row.grant.currency,
      grantTotal: row.grant.totalAmount.toFixed(2),
      allocated: row.amount.toFixed(2),
    })),
    milestones: project.milestones.map((milestone) => {
      const completed = milestone.activities.filter((a) => toDate.activityStates.get(a.id) === "COMPLETED").length;
      const total = milestone.activities.length;
      return {
        title: milestone.title,
        targetDate: toDateOnly(milestone.targetDate),
        status: milestoneStatus(total > 0 && completed === total, milestone.targetDate, end),
        activitiesCompleted: completed,
        activitiesTotal: total,
      };
    }),
    kpis: project.kpis.map((kpi) => {
      const achieved = toDate.achieved.get(kpi.id) ?? new Prisma.Decimal(0);
      const target = kpi.commitments[0]?.targetValue;
      return {
        name: kpi.name,
        unit: kpi.unit,
        type: kpi.type,
        aggregation: kpi.aggregation,
        rule: AGGREGATION_RULE_TEXT[kpi.aggregation],
        inPeriod: reported.has(kpi.id) ? (thisPeriod.achieved.get(kpi.id) ?? new Prisma.Decimal(0)).toString() : null,
        toDate: achieved.toString(),
        target: target?.toString() ?? null,
        percentOfTarget:
          target && !target.isZero() ? achieved.div(target).mul(100).toDecimalPlaces(1).toNumber() : null,
      };
    }),
    notes: [...inPeriod]
      .reverse()
      .filter((row) => row.notes)
      .map((row) => ({
        periodStart: toDateOnly(row.periodStart),
        periodEnd: toDateOnly(row.periodEnd),
        text: row.notes ?? "",
      })),
    photos: photos.map((photo) => ({
      evidenceId: photo.id,
      fileName: photo.fileName,
      blobKey: photo.blobKey,
      contentType: photo.contentType,
    })),
    approvedSubmissions: inPeriod.length,
    money,
  };
}
