import { Prisma } from "@prisma/client";
import {
  CHECK_ESCALATION_DAYS,
  FIELD_SETUP_ROLES,
  parseDateOnly,
  reportableMonths,
  toDateOnly,
  type OpsOverview,
  type OpsProjectOverview,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { loadMoneyTotals } from "@/modules/money/service";
import { today } from "@/modules/projects/today";
import { latestCheck, latestReview, submissionState } from "@/modules/submissions/approved";

/**
 * What an operations manager needs to chase, per project they work on: sites that have not
 * reported for the latest month, updates sent back, updates waiting for a first check, open
 * blockers, and spending against what funders allocated. Read only; everything is worked out
 * from the same records as the rest of the product.
 */
export async function getOpsOverview(user: AuthenticatedUser | null | undefined): Promise<OpsOverview> {
  assertHasRole(user, FIELD_SETUP_ROLES);
  const month = reportableMonths(toDateOnly(today()), 1)[0];
  if (!month) throw new Error("No reporting month.");
  const monthStart = parseDateOnly(month.start);

  const projects = await prisma.project.findMany({
    where: { ...staffProjectFilter(user), status: { not: "COMPLETED" } },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      sites: { where: { archivedAt: null }, select: { id: true, name: true } },
      funding: { select: { amount: true } },
    },
  });

  const rows: OpsProjectOverview[] = [];
  for (const project of projects) {
    const [submissions, blockers, totals] = await Promise.all([
      prisma.submission.findMany({
        where: { projectId: project.id, supersededBy: { is: null } },
        select: {
          siteId: true,
          periodStart: true,
          submittedAt: true,
          submittedBy: { select: { role: true } },
          reviews: latestReview,
          checks: latestCheck,
        },
      }),
      prisma.comment.count({ where: { projectId: project.id, isBlocker: true, resolvedAt: null } }),
      loadMoneyTotals(project.id, undefined, undefined, { includeUnverified: true }),
    ]);
    const reportedSites = new Set(
      submissions.filter((s) => s.periodStart.getTime() === monthStart.getTime() && s.siteId).map((s) => s.siteId)
    );
    rows.push({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      sitesNotReported: project.sites.filter((site) => !reportedSites.has(site.id)).map((site) => ({ siteId: site.id, name: site.name })),
      changesRequested: submissions.filter((s) => submissionState(s.reviews, s.checks) === "changes_requested").length,
      awaitingFirstCheck: submissions.filter(
        (s) => s.submittedBy.role === "field" && s.checks.length === 0 && s.reviews.length === 0
      ).length,
      checksOverdue: submissions.filter(
        (s) =>
          s.submittedBy.role === "field" &&
          s.checks.length === 0 &&
          s.reviews.length === 0 &&
          Date.now() - s.submittedAt.getTime() >= CHECK_ESCALATION_DAYS * 24 * 60 * 60 * 1000
      ).length,
      openBlockers: blockers,
      allocated: project.funding.reduce((sum, f) => sum.add(f.amount), new Prisma.Decimal(0)).toFixed(2),
      spent: totals.spent,
      currency: totals.currency,
    });
  }
  return { month: { start: month.start, end: month.end }, projects: rows };
}
