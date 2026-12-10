import { Prisma } from "@prisma/client";
import {
  FIELD_OUTCOME_STATE,
  clientIdSchema,
  confirmUploadSchema,
  fieldBlockerSchema,
  fieldSubmissionSchema,
  findBaseline,
  isLowerValue,
  idSchema,
  toDateOnly,
  type FieldBlocker,
  type FieldUpdate,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { blockerRaised, fieldUpdateReceived } from "@/modules/notifications/events";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertExpenseCategory } from "@/modules/catalog/service";
import { AuthorizationError, assertFieldScope, assertSameSite, type AuthenticatedUser, type FieldScope } from "@/lib/permissions";
import { assertSpendAllowed } from "@/modules/money/restrictions";
import { encodeExpense } from "@/modules/money/encoding";
import { loadApprovedProgress } from "@/modules/progress/approved-data";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { createReadSasUrl } from "@/modules/storage/blob";
import { verifyUploadedPhoto } from "@/modules/storage/verify";
import { composeNotes } from "@/modules/submissions/notes";
import { assignedActivitiesWhere, findOwnUpdate, ownUpdatesWhere } from "./queries";

const MAX_BLOCKERS_PER_DAY = 30;
const blockerInput = fieldBlockerSchema.extend({ siteId: idSchema.optional(), photo: confirmUploadSchema.optional() });

async function siteNameOf(siteId: string): Promise<string | null> {
  return (await prisma.site.findUnique({ where: { id: siteId }, select: { name: true } }))?.name ?? null;
}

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
): Promise<{ id: string; duplicate: boolean }> {
  const scope = await assertFieldScope(user);
  assertSiteInBody(scope, input);
  if (input && typeof input === "object" && "draftOwnerId" in input && input.draftOwnerId !== scope.user.id) {
    throw new AuthorizationError("Sign in with the account that created this draft.", 403);
  }
  // A replay of an update that already arrived returns that update, before any other check:
  // the figures may have moved on since, but the retry must not fail or store it twice.
  const clientId = readClientId(input);
  if (clientId) {
    const already = await prisma.submission.findUnique({
      where: { submittedById_clientId: { submittedById: scope.user.id, clientId } },
      select: { id: true },
    });
    if (already) return { id: already.id, duplicate: true };
  }
  if (supersedesId) await assertOwnLatest(scope, supersedesId);

  const progress = await loadApprovedProgress(scope.projectId);
  const baselines = progress.baselines.filter((row) => row.siteId === scope.siteId);
  const data = fieldSubmissionSchema({ today: toDateOnly(today()), baselines }).parse(input);
  assertSameSite(scope, data.siteId);
  const { kpis, siteName } = await assertAssigned(scope, data);
  // Only the categories open today can be used for new spending.
  for (const row of data.expenses) {
    await assertExpenseCategory(row.category, "expenses");
    await assertSpendAllowed(prisma, scope.projectId, row.category, "expenses");
  }

  const photos: Prisma.EvidenceUncheckedCreateWithoutSubmissionInput[] = [];
  for (const [index, photo] of data.evidence.entries()) {
    const stored = await verifyUploadedPhoto(scope.user, photo).catch((error: unknown) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 409)) {
        throw new ProjectInputError(error.message, `evidence.${index}`);
      }
      throw error;
    });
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
          clientId: data.clientId ?? null,
          clientCapturedAt: data.capturedAt ?? null,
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
          clientId: data.clientId ?? null,
          clientCapturedAt: data.capturedAt?.toISOString() ?? null,
          notes,
          values: data.values,
          activities: data.activities,
          expenses: data.expenses,
          evidence: photos.map(({ blobKey, consentForReports }) => ({ blobKey, consentForReports })),
        },
      });
      return { id: submission.id, duplicate: false };
    }).then(async (saved) => {
      await fieldUpdateReceived(scope.projectId, saved.id, siteName);
      return saved;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Two copies of the same update arrived together: the first one won, which is the same outcome.
      if (clientId) {
        const winner = await prisma.submission.findUnique({
          where: { submittedById_clientId: { submittedById: scope.user.id, clientId } },
          select: { id: true },
        });
        if (winner) return { id: winner.id, duplicate: true };
      }
      throw new ProjectInputError("This update or one of its photos was already sent. Reload to see your updates.");
    }
    throw error;
  }
}

function readClientId(input: unknown): string | null {
  const raw = typeof input === "object" && input !== null ? (input as { clientId?: unknown }).clientId : undefined;
  const parsed = clientIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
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

/**
 * Raise a problem about the coordinator's own site, as it happens. It becomes an open blocker that
 * staff see on the project (and in the ops overview) and resolve with the existing resolve step.
 * Sending the same clientId again returns the first one.
 */
export async function raiseFieldBlocker(
  user: AuthenticatedUser | null | undefined,
  input: unknown
): Promise<{ id: string; duplicate: boolean }> {
  const scope = await assertFieldScope(user);
  assertSiteInBody(scope, input);
  const clientId = readClientId(input);
  if (clientId) {
    const already = await prisma.comment.findUnique({
      where: { authorId_clientId: { authorId: scope.user.id, clientId } },
      select: { id: true },
    });
    if (already) return { id: already.id, duplicate: true };
  }
  const data = blockerInput.parse(input);
  const raisedToday = await prisma.comment.count({
    where: { authorId: scope.user.id, isBlocker: true, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (raisedToday >= MAX_BLOCKERS_PER_DAY) {
    throw new ApiError(429, "rate_limited", "You have raised a lot of blockers today. Ask your operations manager to follow up.");
  }
  if (data.activityId) {
    const assigned = await prisma.activity.count({ where: { id: data.activityId, ...assignedActivitiesWhere(scope) } });
    if (!assigned) throw new ProjectInputError("That activity is not assigned to you.", "activityId");
  }
  if (data.photo) await verifyUploadedPhoto(scope.user, data.photo);
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.comment.create({
        data: {
          projectId: scope.projectId,
          siteId: scope.siteId,
          activityId: data.activityId,
          authorId: scope.user.id,
          body: data.body,
          isBlocker: true,
          clientId: data.clientId ?? null,
        },
      });
      await writeAudit(tx, {
        actorId: scope.user.id,
        entityType: "comment",
        entityId: row.id,
        action: "create",
        after: {
          source: "field", projectId: scope.projectId, siteId: scope.siteId, activityId: data.activityId,
          isBlocker: true, body: data.body, photo: data.photo ?? null,
        },
      });
      return { id: row.id, duplicate: false };
    }).then(async (saved) => {
      await blockerRaised(scope.projectId, saved.id, await siteNameOf(scope.siteId));
      return saved;
    });
  } catch (error) {
    if (clientId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await prisma.comment.findUnique({
        where: { authorId_clientId: { authorId: scope.user.id, clientId } },
        select: { id: true },
      });
      if (winner) return { id: winner.id, duplicate: true };
    }
    throw error;
  }
}

/** The coordinator's own blockers, open ones first. */
export async function listFieldBlockers(user: AuthenticatedUser | null | undefined) {
  const scope = await assertFieldScope(user);
  const rows = await prisma.comment.findMany({
    where: ownBlockersWhere(scope),
    orderBy: { createdAt: "desc" },
    include: { activity: { select: { title: true } } },
  });
  const photos = await blockerPhotos(scope, rows.map(({ id }) => id));
  return rows
    .map((row) => ({
      id: row.id,
      body: row.body,
      activityTitle: row.activity?.title ?? null,
      raisedAt: row.createdAt.toISOString(),
      resolved: row.resolvedAt !== null,
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      photoName: photos.get(row.id)?.fileName ?? null,
    } satisfies FieldBlocker & { photoName: string | null }))
    .sort((a, b) => Number(a.resolved) - Number(b.resolved));
}

function ownBlockersWhere(scope: FieldScope) {
  return { authorId: scope.user.id, projectId: scope.projectId, siteId: scope.siteId, isBlocker: true };
}

// Keep the attachment on the immutable creation event with the blocker it belongs to.
async function blockerPhotos(scope: FieldScope, blockerIds: string[]) {
  if (!blockerIds.length) return new Map<string, ReturnType<typeof confirmUploadSchema.parse>>();
  const events = await prisma.auditLog.findMany({
    where: { entityType: "comment", entityId: { in: blockerIds }, action: "create", actorId: scope.user.id },
    select: { entityId: true, afterJson: true },
  });
  const photos = new Map<string, ReturnType<typeof confirmUploadSchema.parse>>();
  for (const { entityId, afterJson } of events) {
    if (!afterJson || typeof afterJson !== "object" || !("photo" in afterJson)) continue;
    const parsed = confirmUploadSchema.safeParse(afterJson.photo);
    if (parsed.success) photos.set(entityId, parsed.data);
  }
  return photos;
}

export async function getFieldBlockerPhoto(user: AuthenticatedUser | null | undefined, rawId: unknown) {
  const scope = await assertFieldScope(user);
  const id = idSchema.parse(rawId);
  const blocker = await prisma.comment.findFirst({ where: { id, ...ownBlockersWhere(scope) }, select: { id: true } });
  if (!blocker) throw new AuthorizationError("You can only see photos on your own site blockers.", 403);
  const photo = (await blockerPhotos(scope, [id])).get(id);
  if (!photo) throw new ApiError(404, "not_found", "This blocker has no photo.");
  return createReadSasUrl(photo.blobName);
}
