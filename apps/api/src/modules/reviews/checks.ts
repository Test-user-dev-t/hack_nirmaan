import {
  CHECKER_ROLES,
  idSchema,
  submissionCheckSchema,
  toDateOnly,
  type CheckQueueItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  AuthorizationError,
  assertHasRole,
  assertProjectAccess,
  staffProjectFilter,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

/* A field update gets two looks before it counts: the operations manager checks it first, then the
   partnership manager reviews it. The first check is recorded apart from reviews, so it can never
   make an update count as approved. Updates entered by staff go straight to review. */

/**
 * Record the first check of a field update. Once only: if it asks for changes, the coordinator
 * sends a corrected update, which gets its own check.
 */
export async function createSubmissionCheck(
  user: AuthenticatedUser | null | undefined,
  submissionId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  assertHasRole(user, CHECKER_ROLES);
  const submission = await prisma.submission.findUnique({
    where: { id: idSchema.parse(submissionId) },
    select: {
      id: true,
      projectId: true,
      submittedById: true,
      submittedBy: { select: { role: true } },
      supersededBy: { select: { id: true } },
      _count: { select: { reviews: true, checks: true } },
    },
  });
  if (!submission) throw new ApiError(404, "not_found", "Submission not found.");
  const actor = await assertProjectAccess(user, submission.projectId, CHECKER_ROLES);
  if (submission.submittedById === actor.id) {
    throw new AuthorizationError("Maker-checker control: you cannot check your own submission.");
  }
  const data = submissionCheckSchema.parse(input);
  if (submission.submittedBy.role !== "field") {
    throw new ProjectInputError("Only updates from the field need a first check.");
  }
  if (submission.supersededBy) {
    throw new ProjectInputError("This update was corrected. Check the newest version instead.");
  }
  if (submission._count.checks > 0 || submission._count.reviews > 0) {
    throw new ApiError(409, "conflict", "This update has already been checked.");
  }

  return prisma.$transaction(async (tx) => {
    const check = await tx.submissionCheck.create({
      data: { submissionId: submission.id, checkerId: actor.id, ...data },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "submission_check",
      entityId: check.id,
      action: "check",
      after: { submissionId: submission.id, projectId: submission.projectId, ...data },
      ...meta,
    });
    return { id: check.id };
  });
}

/** Field updates waiting for a first check, oldest first, in the projects the checker can see. */
export async function listCheckQueue(
  user: AuthenticatedUser | null | undefined
): Promise<CheckQueueItem[]> {
  assertHasRole(user, CHECKER_ROLES);
  const rows = await prisma.submission.findMany({
    where: {
      submittedBy: { role: "field" },
      checks: { none: {} },
      reviews: { none: {} },
      supersededBy: { is: null },
      project: staffProjectFilter(user),
    },
    orderBy: { submittedAt: "asc" },
    include: {
      project: { select: { code: true, name: true } },
      site: { select: { name: true } },
      submittedBy: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    submissionId: row.id,
    projectId: row.projectId,
    projectCode: row.project.code,
    projectName: row.project.name,
    siteName: row.site?.name ?? null,
    periodStart: toDateOnly(row.periodStart),
    periodEnd: toDateOnly(row.periodEnd),
    submittedAt: row.submittedAt.toISOString(),
    submittedByName: row.submittedBy.name,
    isCorrection: row.supersedesId !== null,
  }));
}
