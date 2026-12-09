import { Prisma } from "@prisma/client";
import { idSchema, type ReportIssueAudience, type Role } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { reportIssued } from "@/modules/notifications/events";
import { prisma } from "@/lib/db";
import { AuthorizationError, assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";

import { isShareableReport } from "./workflow";

/** The snapshot's project, after checking the caller may issue reports on it. */
export async function issuableSnapshot(user: AuthenticatedUser | null | undefined, snapshotId: string, roles: readonly Role[]) {
  assertHasRole(user, roles);
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { id: snapshotId },
    select: { id: true, projectId: true, versionNo: true, status: true },
  });
  // An unknown id and someone else's project read the same, so ids cannot be probed.
  if (!snapshot) throw new AuthorizationError("You do not have access to this report.", 403);
  const actor = await assertProjectAccess(user, snapshot.projectId, roles);
  idSchema.parse(snapshotId);
  return { actor, snapshot };
}

/** Who gains access when this snapshot is issued: the active contacts of every funding partner. */
export async function getIssueAudience(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string
): Promise<ReportIssueAudience> {
  const { snapshot } = await issuableSnapshot(user, snapshotId, ["admin", "partnership"]);
  const partners = await prisma.partner.findMany({
    where: { grants: { some: { funding: { some: { projectId: snapshot.projectId } } } } },
    orderBy: { name: "asc" },
    select: {
      name: true,
      contacts: {
        where: { revokedAt: null },
        orderBy: { createdAt: "asc" },
        select: { user: { select: { name: true, email: true } } },
      },
    },
  });
  return { partners: partners.map((p) => ({ name: p.name, contacts: p.contacts.map((c) => c.user) })) };
}

/**
 * Issue a snapshot to the funder. Append-only: one report_issue row per snapshot; issuing again
 * returns the existing row and writes nothing.
 */
export async function issueReport(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  meta: AuditRequestMeta = {}
): Promise<{ created: boolean; issuedAt: string; versionNo: number }> {
  const { actor, snapshot } = await issuableSnapshot(user, snapshotId, ["partnership"]);
  if (!isShareableReport(snapshot.status)) throw new ApiError(409, "conflict", "Finalise the report before issuing it.");
  const existing = await prisma.reportIssue.findUnique({ where: { snapshotId: snapshot.id } });
  if (existing) return { created: false, issuedAt: existing.issuedAt.toISOString(), versionNo: snapshot.versionNo };
  try {
    const row = await prisma.$transaction(async (tx) => {
      const issue = await tx.reportIssue.create({ data: { snapshotId: snapshot.id, issuedById: actor.id } });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "report_issue",
        entityId: issue.id,
        action: "issue",
        after: { snapshotId: snapshot.id, projectId: snapshot.projectId, versionNo: snapshot.versionNo },
        ...meta,
      });
      return issue;
    });
    await reportIssued(snapshot.projectId, snapshot.id);
    return { created: true, issuedAt: row.issuedAt.toISOString(), versionNo: snapshot.versionNo };
  } catch (error) {
    // Two people pressed "Issue" at the same moment: the first one won, which is the same outcome.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const row = await prisma.reportIssue.findUniqueOrThrow({ where: { snapshotId: snapshot.id } });
      return { created: false, issuedAt: row.issuedAt.toISOString(), versionNo: snapshot.versionNo };
    }
    throw error;
  }
}
