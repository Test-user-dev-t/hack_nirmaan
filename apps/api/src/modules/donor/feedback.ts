import { Prisma } from "@prisma/client";
import {
  REPORT_ROLES,
  type Role,
  acknowledgeReportSchema,
  idSchema,
  reportMessageSchema,
  staffReportReplySchema,
  type ReportThread,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { funderQuestion, funderReply } from "@/modules/notifications/events";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  AuthorizationError,
  assertDonor,
  assertHasRole,
  assertProjectAccess,
  withOrgWideRead,
  type AuthenticatedUser,
} from "@/lib/permissions";

/*
 * Funders and Nirmaan talk about an issued report. The thread is per funder (snapshot + partner),
 * so one funder never sees another's messages on a shared project. Everything is append-only;
 * a funder sees staff as "Nirmaan team".
 */

const STAFF_LABEL = "Nirmaan team";
const MAX_FUNDER_MESSAGES_PER_DAY = 20;

/** The funder (partner) this contact belongs to for this project, after checking the report is theirs and issued. */
async function funderSnapshot(user: AuthenticatedUser | null | undefined, snapshotId: string) {
  const { user: caller } = await assertDonor(user);
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { id: idSchema.parse(snapshotId) },
    select: { id: true, projectId: true, issue: { select: { id: true } } },
  });
  const contact = snapshot
    ? await prisma.partnerContact.findFirst({
        where: {
          userId: caller.id,
          revokedAt: null,
          partner: { grants: { some: { funding: { some: { projectId: snapshot.projectId } } } } },
        },
        orderBy: { createdAt: "asc" },
        select: { partnerId: true, partner: { select: { name: true } } },
      })
    : null;
  // Unknown, not issued and not theirs all read the same, so ids cannot be probed.
  if (!snapshot || !snapshot.issue || !contact) throw new AuthorizationError("This report has not been shared with you.", 403);
  return { caller, snapshot, partnerId: contact.partnerId, funderName: contact.partner.name };
}

async function loadThread(snapshotId: string, partnerId: string, funderName: string, forFunder: boolean): Promise<ReportThread> {
  const [acks, messages] = await Promise.all([
    prisma.reportAcknowledgement.findMany({
      where: { snapshotId, partnerId },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { name: true } } },
    }),
    prisma.reportMessage.findMany({
      where: { snapshotId, partnerId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: { author: { select: { name: true } } },
    }),
  ]);
  return {
    funderName,
    acknowledgements: acks.map((a) => ({ name: a.user.name, funderName, note: a.note, createdAt: a.createdAt.toISOString() })),
    messages: messages.map((m) => ({
      id: m.id,
      authorName: m.fromFunder || !forFunder ? m.author.name : STAFF_LABEL,
      fromFunder: m.fromFunder,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function getDonorThread(user: AuthenticatedUser | null | undefined, snapshotId: string): Promise<ReportThread> {
  const { snapshot, partnerId, funderName } = await funderSnapshot(user, snapshotId);
  return loadThread(snapshot.id, partnerId, funderName, true);
}

/** Confirm the report was received and read. Once per person; asking again changes nothing. */
export async function acknowledgeReport(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ created: boolean }> {
  const { caller, snapshot, partnerId } = await funderSnapshot(user, snapshotId);
  const data = acknowledgeReportSchema.parse(input ?? {});
  try {
    await prisma.$transaction(async (tx) => {
      const row = await tx.reportAcknowledgement.create({
        data: { snapshotId: snapshot.id, userId: caller.id, partnerId, note: data.note },
      });
      await writeAudit(tx, {
        actorId: caller.id,
        entityType: "report_acknowledgement",
        entityId: row.id,
        action: "acknowledge",
        after: { snapshotId: snapshot.id, projectId: snapshot.projectId },
        ...meta,
      });
    });
    return { created: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { created: false };
    throw error;
  }
}

export async function askAboutReport(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const { caller, snapshot, partnerId, funderName } = await funderSnapshot(user, snapshotId);
  const data = reportMessageSchema.parse(input);
  // A funder contact may send a limited number of messages a day, so the thread cannot be flooded.
  const sentToday = await prisma.reportMessage.count({
    where: { authorId: caller.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (sentToday >= MAX_FUNDER_MESSAGES_PER_DAY) {
    throw new ApiError(429, "rate_limited", "You have sent a lot of messages today. Please try again tomorrow.");
  }
  const saved = await postMessage(caller.id, snapshot, partnerId, true, data.body, meta);
  await funderQuestion(snapshot.projectId, saved.id, funderName);
  return saved;
}

async function postMessage(
  authorId: string,
  snapshot: { id: string; projectId: string },
  partnerId: string,
  fromFunder: boolean,
  body: string,
  meta: AuditRequestMeta
): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.reportMessage.create({
      data: { snapshotId: snapshot.id, partnerId, authorId, fromFunder, body },
    });
    await writeAudit(tx, {
      actorId: authorId,
      entityType: "report_message",
      entityId: row.id,
      action: "create",
      after: { snapshotId: snapshot.id, projectId: snapshot.projectId, partnerId, fromFunder },
      ...meta,
    });
    return { id: row.id };
  });
}

/** The issued snapshot, after checking the staff member has access to its project. */
async function staffSnapshot(user: AuthenticatedUser | null | undefined, snapshotId: string, roles: readonly Role[]) {
  assertHasRole(user, roles);
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { id: idSchema.parse(snapshotId) },
    select: { id: true, projectId: true, issue: { select: { id: true } } },
  });
  if (!snapshot) throw new AuthorizationError("You do not have access to this report.", 403);
  const actor = await assertProjectAccess(user, snapshot.projectId, roles);
  return { actor, snapshot };
}

/** Every funder's conversation about one report, for the partnership team. */
export async function getStaffThreads(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string
): Promise<{ threads: (ReportThread & { partnerId: string })[] }> {
  const { snapshot } = await staffSnapshot(user, snapshotId, withOrgWideRead(REPORT_ROLES));
  const partners = await prisma.partner.findMany({
    where: { grants: { some: { funding: { some: { projectId: snapshot.projectId } } } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const threads = await Promise.all(
    partners.map(async (p) => ({ partnerId: p.id, ...(await loadThread(snapshot.id, p.id, p.name, false)) }))
  );
  return { threads };
}

/** Answer one funder. Only on an issued report, and only to a funder of that project. */
export async function replyToFunder(
  user: AuthenticatedUser | null | undefined,
  snapshotId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const { actor, snapshot } = await staffSnapshot(user, snapshotId, REPORT_ROLES);
  const data = staffReportReplySchema.parse(input);
  if (!snapshot.issue) throw new AuthorizationError("This report has not been issued to the funder yet.", 403);
  const funds = await prisma.partner.count({
    where: { id: data.partnerId, grants: { some: { funding: { some: { projectId: snapshot.projectId } } } } },
  });
  if (!funds) throw new AuthorizationError("That funder does not fund this project.", 403);
  const saved = await postMessage(actor.id, snapshot, data.partnerId, false, data.body, meta);
  await funderReply(snapshot.projectId, saved.id, data.partnerId);
  return saved;
}
