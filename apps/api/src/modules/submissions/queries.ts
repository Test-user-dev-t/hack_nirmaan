import type { PageRequest } from "@/lib/pagination";
import type { Prisma } from "@prisma/client";
import {
  ROLES,
  type Baseline,
  SUBMITTER_ROLES,
  idSchema,
  toDateOnly,
  type SubmissionDetail,
  type SubmissionFormContext,
  type SubmissionListItem,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { createReadSasUrl } from "@/modules/storage/blob";
import { latestCheck, latestReview, submissionState } from "./approved";
import { loadReportingContext } from "./context";
import { typedNotes } from "./notes";

const summaryInclude = {
  submittedBy: { select: { name: true } },
  supersededBy: { select: { id: true } },
  reviews: latestReview,
  checks: latestCheck,
  _count: { select: { evidence: true } },
} satisfies Prisma.SubmissionInclude;

type SummaryRow = Prisma.SubmissionGetPayload<{ include: typeof summaryInclude }>;

function toListItem(row: SummaryRow): SubmissionListItem {
  return {
    id: row.id,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    submittedAt: row.submittedAt.toISOString(),
    submittedByName: row.submittedBy.name,
    state: submissionState(row.reviews, row.checks),
    supersedesId: row.supersedesId,
    supersededById: row.supersededBy?.id ?? null,
    photoCount: row._count.evidence,
  };
}

/** Submission history, newest first. Every project member may read it. */
export async function countSubmissions(user: AuthenticatedUser | null | undefined, projectId: string): Promise<number> {
  await assertProjectAccess(user, projectId, ROLES);
  return prisma.submission.count({ where: { projectId } });
}

export async function listSubmissions(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  page?: PageRequest
): Promise<SubmissionListItem[]> {
  await assertProjectAccess(user, projectId, ROLES);
  const rows = await prisma.submission.findMany({
    where: { projectId },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
    include: summaryInclude,
  });
  return rows.map(toListItem);
}

/** One submission of this project, or null. Photo links are short-lived and read-only. */
export async function getSubmission(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  submissionId: string
): Promise<SubmissionDetail | null> {
  await assertProjectAccess(user, projectId, ROLES);
  const row = await prisma.submission.findFirst({
    // Filtering by project stops reading another project's submission through your own.
    where: { id: idSchema.parse(submissionId), projectId },
    include: {
      ...summaryInclude,
      kpiValues: {
        orderBy: [{ kpi: { name: "asc" } }, { site: { name: "asc" } }],
        include: { kpi: { select: { name: true, unit: true } }, site: { select: { name: true } } },
      },
      activityStates: {
        orderBy: { activity: { title: "asc" } },
        include: { activity: { select: { title: true } } },
      },
      evidence: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
  if (!row) return null;
  const reviews = await prisma.review.findMany({
    where: { submissionId: row.id },
    orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
    include: { reviewer: { select: { name: true } } },
  });

  return {
    ...toListItem(row),
    reviews: reviews.map((review) => ({
      id: review.id,
      decision: review.decision,
      comment: review.comment,
      reviewerName: review.reviewer.name,
      decidedAt: review.decidedAt.toISOString(),
    })),
    notes: row.notes,
    values: row.kpiValues.map((item) => ({
      kpiName: item.kpi.name,
      unit: item.kpi.unit,
      siteName: item.site?.name ?? null,
      value: item.value.toString(),
    })),
    activities: row.activityStates.map((item) => ({
      title: item.activity.title,
      state: item.state,
      note: item.note,
    })),
    evidence: await Promise.all(
      row.evidence.map(async (item) => ({
        id: item.id,
        fileName: item.fileName,
        consentForReports: item.consentForReports,
        readUrl: (await createReadSasUrl(item.blobKey)).url,
      }))
    ),
  };
}

/** Data for the submit form, optionally prefilled from the submission being corrected. */
export async function getSubmissionFormContext(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  correctsId?: string
): Promise<SubmissionFormContext & { latestApprovedValues: Baseline[] }> {
  await assertProjectAccess(user, projectId, SUBMITTER_ROLES);
  const context = await loadReportingContext(projectId);

  let correcting: SubmissionFormContext["correcting"] = null;
  if (correctsId) {
    const row = await prisma.submission.findFirst({
      where: { id: idSchema.parse(correctsId), projectId },
      include: {
        supersededBy: { select: { id: true } },
        kpiValues: true,
        activityStates: true,
        _count: { select: { evidence: true } },
      },
    });
    if (!row) throw new ProjectInputError("That submission is not part of this project.");
    if (row.supersededBy) {
      throw new ProjectInputError(
        "This submission has already been corrected. Correct the newest version instead."
      );
    }
    correcting = {
      id: row.id,
      periodStart: toDateOnly(row.periodStart),
      periodEnd: toDateOnly(row.periodEnd),
      notes: typedNotes(row.notes),
      values: row.kpiValues.map(({ kpiId, siteId, value }) => ({
        kpiId,
        siteId,
        value: value.toString(),
      })),
      activities: row.activityStates.map(({ activityId, state, note }) => ({
        activityId,
        state,
        note,
      })),
      photoCount: row._count.evidence,
    };
  }

  return {
    today: toDateOnly(today()),
    kpis: context.kpis,
    sites: context.sites,
    activities: context.activities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      milestoneTitle: activity.milestone.title,
      siteName: activity.site?.name ?? null,
    })),
    baselines: context.baselines,
    latestApprovedValues: context.latestApprovedValues,
    correcting,
  };
}
