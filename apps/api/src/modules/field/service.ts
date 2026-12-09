import { Prisma } from "@prisma/client";
import {
  FIELD_OUTCOME_STATE,
  fieldSubmissionSchema,
  findBaseline,
  isLowerValue,
  toDateOnly,
  type FieldUpdate,
} from "@nirman/shared";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertExpenseCategory } from "@/modules/catalog/service";
import { AuthorizationError, assertFieldScope, assertSameSite, type AuthenticatedUser, type FieldScope } from "@/lib/permissions";
import { encodeExpense } from "@/modules/money/encoding";
import { loadApprovedProgress } from "@/modules/progress/approved-data";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { verifyUploadedPhoto } from "@/modules/storage/verify";
import { composeNotes } from "@/modules/submissions/notes";
import { assignedActivitiesWhere, findOwnUpdate, ownUpdatesWhere } from "./queries";

type FieldSubmission = ReturnType<ReturnType<typeof fieldSubmissionSchema>["parse"]>;

/** Check the site before anything else: another site's id is refused, not reported as a typo. */
function assertSiteInBody(scope: FieldScope, input: unknown): void {
  const siteId = typeof input === "object" && input !== null ? (input as { siteId?: unknown }).siteId : undefined;
  if (typeof siteId === "string" && siteId.trim() !== "") assertSameSite(scope, siteId.trim());
}

/** Every activity and number must be one this coordinator reports on. */
async function assertAssigned(scope: FieldScope, data: FieldSubmission) {
  const [activities, kpis, site] = await Promise.all([
    prisma.activity.findMany({ where: assignedActivitiesWhere(scope), select: { id: true } }),
    prisma.kpi.findMany({ where: { projectId: scope.projectId }, select: { id: true, name: true } }),
    prisma.site.findUniqueOrThrow({ where: { id: scope.siteId }, select: { name: true } }),
  ]);
  const activityIds = new Set(activities.map((a) => a.id));
  const kpiIds = new Set(kpis.map((k) => k.id));
  data.activities.forEach((row, index) => {
    if (!activityIds.has(row.activityId)) {
      throw new ProjectInputError("That activity is not assigned to you.", `activities.${index}.outcome`);
    }
  });
  data.values.forEach((row, index) => {
    if (!kpiIds.has(row.kpiId)) throw new ProjectInputError("That number is not part of this project.", `values.${index}.value`);
  });
  return { kpis, siteName: site.name };
}

/** A correction must point at the coordinator's own, newest update for their site. */
async function assertOwnLatest(scope: FieldScope, submissionId: string): Promise<void> {
  const original = await prisma.submission.findFirst({
    where: { id: submissionId, ...ownUpdatesWhere(scope) },
    select: { supersededBy: { select: { id: true } } },
  });
  if (!original) throw new AuthorizationError("You can only correct your own updates.", 403);
  if (original.supersededBy) {
    throw new ProjectInputError("You already sent a correction for this update. Correct the newest one instead.");
  }
}

/**
 * Record a field update for the coordinator's own site: activity outcomes, numbers, spending and
 * photos, in one transaction. A correction is a new update pointing at the old one.
 */
async function saveFieldUpdate(
  user: AuthenticatedUser | null | undefined,
  input: unknown,
  supersedesId: string | null
): Promise<{ id: string }> {
  const scope = await assertFieldScope(user);
  assertSiteInBody(scope, input);
  if (supersedesId) await assertOwnLatest(scope, supersedesId);

  const progress = await loadApprovedProgress(scope.projectId);
  const baselines = progress.baselines.filter((row) => row.siteId === scope.siteId);
  const data = fieldSubmissionSchema({ today: toDateOnly(today()), baselines }).parse(input);
  assertSameSite(scope, data.siteId);
  const { kpis, siteName } = await assertAssigned(scope, data);
  // Only the categories open today can be used for new spending.
  for (const row of data.expenses) await assertExpenseCategory(row.category, "expenses");

  const photos: Prisma.EvidenceUncheckedCreateWithoutSubmissionInput[] = [];
  for (const photo of data.evidence) {
    const stored = await verifyUploadedPhoto(scope.user, photo);
    photos.push({
      blobKey: photo.blobName,
      fileName: photo.fileName,
      contentType: stored.contentType ?? photo.contentType,
      sizeBytes: stored.contentLength,
      consentForReports: photo.consentForReports,
      uploadedById: scope.user.id,
    });
  }

  const explanations = data.values.flatMap((row) => {
    const baseline = findBaseline(baselines, row.kpiId, scope.siteId);
    if (!row.decreaseReason || baseline === null || !isLowerValue(row.value, baseline)) return [];
    const name = kpis.find((k) => k.id === row.kpiId)?.name ?? row.kpiId;
    return [{ label: `${name} (${siteName}), ${row.value} after ${baseline}`, reason: row.decreaseReason }];
  });
  const notes = composeNotes(data.notes, explanations);

  try {
    return await prisma.$transaction(async (tx) => {
      const submission = await tx.submission.create({
        data: {
          projectId: scope.projectId,
          siteId: scope.siteId,
          periodStart: data.periodStart,
          periodEnd: data.periodEnd,
          notes,
          supersedesId,
          submittedById: scope.user.id,
          kpiValues: { create: data.values.map((row) => ({ kpiId: row.kpiId, siteId: scope.siteId, value: row.value })) },
          activityStates: {
            create: data.activities.map((row) => ({
              activityId: row.activityId,
              state: FIELD_OUTCOME_STATE[row.outcome],
              note: row.note,
            })),
          },
          evidence: { create: photos },
        },
      });
      if (data.expenses.length > 0) {
        await tx.expenseEntry.createMany({
          data: data.expenses.map((row) => ({
            projectId: scope.projectId,
            siteId: scope.siteId,
            submissionId: submission.id,
            amount: row.amount,
            spentOn: data.periodEnd,
            description: encodeExpense(row.category, row.note ?? `Spent at ${siteName}`),
            recordedById: scope.user.id,
          })),
        });
      }
      await writeAudit(tx, {
        actorId: scope.user.id,
        entityType: "submission",
        entityId: submission.id,
        action: supersedesId ? "correct" : "submit",
        after: {
          source: "field",
          projectId: scope.projectId,
          siteId: scope.siteId,
          periodStart: toDateOnly(data.periodStart),
          periodEnd: toDateOnly(data.periodEnd),
          supersedesId,
          notes,
          values: data.values,
          activities: data.activities,
          expenses: data.expenses,
          evidence: photos.map(({ blobKey, consentForReports }) => ({ blobKey, consentForReports })),
        },
      });
      return { id: submission.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectInputError("This update or one of its photos was already sent. Reload to see your updates.");
    }
    throw error;
  }
}

export function createFieldUpdate(user: AuthenticatedUser | null | undefined, input: unknown) {
  return saveFieldUpdate(user, input, null);
}

export function correctFieldUpdate(user: AuthenticatedUser | null | undefined, submissionId: string, input: unknown) {
  return saveFieldUpdate(user, input, submissionId);
}

/** One of the coordinator's own updates. Anyone else's is 403, whether or not it exists. */
export async function getFieldUpdate(user: AuthenticatedUser | null | undefined, submissionId: string): Promise<FieldUpdate> {
  const found = await findOwnUpdate(user, submissionId);
  if (!found) throw new AuthorizationError("You can only see your own updates.", 403);
  return found;
}
