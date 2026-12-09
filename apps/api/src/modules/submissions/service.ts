import { Prisma } from "@prisma/client";
import {
  SUBMITTER_ROLES,
  createSubmissionSchema,
  findBaseline,
  idSchema,
  isLowerValue,
  toDateOnly,
} from "@nirman/shared";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { verifyUploadedPhoto } from "@/modules/storage/verify";
import { loadReportingContext, type ReportingContext } from "./context";
import { composeNotes } from "./notes";
import { notifyUsers } from "@/modules/notifications/service";

type Submission = ReturnType<ReturnType<typeof createSubmissionSchema>["parse"]>;

/** Everything referred to must belong to this project, and sites must be used consistently. */
function assertBelongsToProject(data: Submission, context: ReportingContext): void {
  const kpiIds = new Set(context.kpis.map((kpi) => kpi.id));
  const siteIds = new Set(context.sites.map((site) => site.id));
  const activityIds = new Set(context.activities.map((activity) => activity.id));

  data.values.forEach((row, index) => {
    const field = `values.${index}.value`;
    if (!kpiIds.has(row.kpiId)) {
      throw new ProjectInputError("That KPI is not part of this project.", field);
    }
    const siteIsValid = siteIds.size === 0 ? row.siteId === null : siteIds.has(row.siteId ?? "");
    if (!siteIsValid) {
      throw new ProjectInputError("Choose a site of this project for each value.", field);
    }
  });
  if (data.activities.some((row) => !activityIds.has(row.activityId))) {
    throw new ProjectInputError("That activity is not part of this project.", "activities");
  }
}

async function assertCanCorrect(projectId: string, submissionId: string): Promise<void> {
  const original = await prisma.submission.findFirst({
    where: { id: submissionId, projectId },
    select: { supersededBy: { select: { id: true } } },
  });
  if (!original) {
    throw new ProjectInputError("That submission is not part of this project.", "supersedesId");
  }
  if (original.supersededBy) {
    throw new ProjectInputError(
      "This submission has already been corrected. Correct the newest version instead.",
      "supersedesId"
    );
  }
}

function lowerValueExplanations(data: Submission, context: ReportingContext) {
  return data.values.flatMap((row) => {
    const baseline = findBaseline(context.baselines, row.kpiId, row.siteId);
    if (!row.decreaseReason || baseline === null || !isLowerValue(row.value, baseline)) return [];
    const kpi = context.kpis.find((item) => item.id === row.kpiId)?.name ?? row.kpiId;
    const site = context.sites.find((item) => item.id === row.siteId)?.name;
    return [
      {
        label: `${kpi}${site ? ` (${site})` : ""}, ${row.value} after ${baseline}`,
        reason: row.decreaseReason,
      },
    ];
  });
}

/**
 * Record a progress update. A correction is a new submission pointing at the old one;
 * nothing already submitted is changed.
 */
export async function createSubmission(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, SUBMITTER_ROLES);
  const id = idSchema.parse(projectId);
  const context = await loadReportingContext(id);
  const data = createSubmissionSchema({
    today: toDateOnly(today()),
    baselines: context.baselines,
  }).parse(input);

  assertBelongsToProject(data, context);
  if (data.supersedesId) await assertCanCorrect(id, data.supersedesId);

  const photos: Prisma.EvidenceUncheckedCreateWithoutSubmissionInput[] = [];
  for (const photo of data.evidence) {
    const stored = await verifyUploadedPhoto(actor, photo);
    photos.push({
      blobKey: photo.blobName,
      fileName: photo.fileName,
      contentType: stored.contentType ?? photo.contentType,
      sizeBytes: stored.contentLength,
      consentForReports: photo.consentForReports,
      uploadedById: actor.id,
    });
  }
  const notes = composeNotes(data.notes, lowerValueExplanations(data, context));

  try {
    return await prisma.$transaction(async (tx) => {
      const submission = await tx.submission.create({
        data: {
          projectId: id,
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          notes,
          supersedesId: data.supersedesId,
          submittedById: actor.id,
          kpiValues: {
            create: data.values.map(({ kpiId, siteId, value }) => ({ kpiId, siteId, value })),
          },
          activityStates: { create: data.activities },
          evidence: { create: photos },
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "submission",
        entityId: submission.id,
        action: data.supersedesId ? "correct" : "submit",
        after: {
          projectId: id,
          periodStart: toDateOnly(data.periodStart),
          periodEnd: toDateOnly(data.periodEnd),
          supersedesId: data.supersedesId,
          notes,
          values: data.values,
          activities: data.activities,
          evidence: photos.map(({ blobKey, consentForReports }) => ({ blobKey, consentForReports })),
        },
      });
      const reviewers = await tx.user.findMany({
        where: {
          id: { not: actor.id },
          OR: [
            { role: "admin" },
            { role: "partnership", projectMemberships: { some: { projectId: id } } },
          ],
        },
        select: { id: true },
      });
      const project = await tx.project.findUnique({ where: { id }, select: { code: true, name: true } });
      if (project) {
        await notifyUsers(tx, reviewers.map(({ id: userId }) => userId), {
          projectId: id,
          kind: "SUBMISSION",
          title: "Progress update ready for review",
          body: `${project.code} · ${project.name} · ${toDateOnly(data.periodStart)} to ${toDateOnly(data.periodEnd)}`,
          href: "/reviews",
        });
      }
      return { id: submission.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectInputError(
        "This submission or one of its photos was already saved. Reload the page and check the history."
      );
    }
    throw error;
  }
}
