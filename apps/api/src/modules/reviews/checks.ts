import type { Prisma } from "@prisma/client";
import type { PageRequest } from "@/lib/pagination";
import {
  CHECKER_ROLES,
  ORG_WIDE_ROLES,
  CHECK_ESCALATION_DAYS,
  ESCALATED_CHECKER_ROLES,
  idSchema,
  submissionCheckSchema,
  toDateOnly,
  type CheckQueueItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { firstCheckDone } from "@/modules/notifications/events";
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

const DAY_MS = 24 * 60 * 60 * 1000;
export const CHECK_ROLES = [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES];
const CHECK_VIEW_ROLES = [...ORG_WIDE_ROLES, ...CHECK_ROLES];
const waitingDaysSince = (sentAt: Date) => Math.floor((Date.now() - sentAt.getTime()) / DAY_MS);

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
  assertHasRole(user, CHECK_ROLES);
  const submission = await prisma.submission.findUnique({
    where: { id: idSchema.parse(submissionId) },
    select: {
      id: true,
      projectId: true,
      submittedById: true,
      submittedAt: true,
      submittedBy: { select: { role: true } },
      supersededBy: { select: { id: true } },
      _count: { select: { reviews: true, checks: true } },
    },
  });
  if (!submission) throw new ApiError(404, "not_found", "Submission not found.");
  const actor = await assertProjectAccess(user, submission.projectId, CHECK_ROLES);
  // Operations checks first. The partnership manager may step in only after the escalation time.
  if (!CHECKER_ROLES.includes(actor.role) && waitingDaysSince(submission.submittedAt) < CHECK_ESCALATION_DAYS) {
    throw new AuthorizationError(`Operations has ${CHECK_ESCALATION_DAYS} days to check this update first.`);
  }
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
  }).then(async (saved) => {
    await firstCheckDone({
      projectId: submission.projectId,
      submissionId: submission.id,
      submittedById: submission.submittedById,
      passed: data.decision === "PASSED",
    });
    return saved;
  });
}

function checkQueueWhere(user: AuthenticatedUser): Prisma.SubmissionWhereInput {
  // The partnership manager sees only the updates that have waited past the escalation time.
  const escalatedOnly = !CHECKER_ROLES.includes(user.role) && !ORG_WIDE_ROLES.includes(user.role);
  return {
      ...(escalatedOnly ? { submittedAt: { lte: new Date(Date.now() - CHECK_ESCALATION_DAYS * DAY_MS) } } : {}),
      submittedBy: { role: "field" },
      checks: { none: {} },
      reviews: { none: {} },
      supersededBy: { is: null },
      project: staffProjectFilter(user),
  };
}

export async function countCheckQueue(user: AuthenticatedUser | null | undefined): Promise<number> {
  assertHasRole(user, CHECK_VIEW_ROLES);
  return prisma.submission.count({ where: checkQueueWhere(user) });
}

/** Field updates waiting for a first check, oldest first, in the projects the checker can see. */
export async function listCheckQueue(
  user: AuthenticatedUser | null | undefined,
  page?: PageRequest
): Promise<CheckQueueItem[]> {
  assertHasRole(user, CHECK_VIEW_ROLES);
  const rows = await prisma.submission.findMany({
    where: checkQueueWhere(user),
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    ...(page ? { skip: page.offset, take: page.limit } : {}),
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
    waitingDays: waitingDaysSince(row.submittedAt),
    escalated: waitingDaysSince(row.submittedAt) >= CHECK_ESCALATION_DAYS,
  }));
}
