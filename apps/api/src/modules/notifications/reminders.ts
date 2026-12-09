import { Prisma } from "@prisma/client";
import { CHECK_REMINDER_DAYS, ROLES, staffRoleSchema, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { notify } from "./service";
import { computeProjectHealth } from "@/modules/dashboard/health";
import { interactionVisibility } from "@/modules/interactions/access";
import { isMilestoneDone, loadApprovedProgress } from "@/modules/progress/approved-data";

export interface ProjectAlert {
  projectId: string;
  code: string;
  name: string;
  overdueMilestones: { title: string; targetDate: string }[];
  /** Days without an update, when the project is stale. */
  staleDays: number | null;
  /** Field updates that have waited for the operations first check for too long. */
  checksWaiting: number;
}

export interface Digest {
  userId: string;
  name: string;
  email: string;
  date: string;
  alerts: ProjectAlert[];
  acknowledgementsWaiting?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ACK_REMINDER_DAYS = 2;

/** Active projects with overdue milestones or no update for 14+ days, using the dashboard rules. */
export async function findProjectAlerts(today: Date): Promise<ProjectAlert[]> {
  const projects = await prisma.project.findMany({
    where: { status: "ACTIVE" },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      startDate: true,
      milestones: { orderBy: { targetDate: "asc" }, select: { title: true, targetDate: true, activities: { where: { archivedAt: null }, select: { id: true } } } },
      submissions: { orderBy: { submittedAt: "desc" }, take: 1, select: { submittedAt: true } },
    },
  });

  const alerts: ProjectAlert[] = [];
  for (const project of projects) {
    const { activityStates } = await loadApprovedProgress(project.id);
    const milestones = project.milestones.map((m) => ({
      title: m.title,
      targetDate: m.targetDate,
      done: isMilestoneDone(m.activities.map((a) => a.id), activityStates),
    }));
    const latest = project.submissions[0]?.submittedAt ?? null;
    const health = computeProjectHealth({ today, projectStart: project.startDate, milestones, latestSubmissionAt: latest, kpis: [] });
    const checksWaiting = await prisma.submission.count({
      where: {
        projectId: project.id,
        submittedBy: { role: "field" },
        checks: { none: {} },
        reviews: { none: {} },
        supersededBy: { is: null },
        submittedAt: { lte: new Date(today.getTime() - CHECK_REMINDER_DAYS * DAY_MS) },
      },
    });
    if (!health.overdue && !health.stale && checksWaiting === 0) continue;
    const since = latest ?? project.startDate;
    alerts.push({
      projectId: project.id,
      code: project.code,
      name: project.name,
      overdueMilestones: milestones
        .filter((m) => !m.done && m.targetDate.getTime() < today.getTime())
        .map((m) => ({ title: m.title, targetDate: toDateOnly(m.targetDate) })),
      checksWaiting,
      staleDays: health.stale ? Math.floor(today.getTime() / DAY_MS) - Math.floor(since.getTime() / DAY_MS) : null,
    });
  }
  return alerts;
}

/** One digest per staff user: their own projects' alerts; admins get every project's. */
export async function buildDigests(today: Date, alerts: readonly ProjectAlert[], now = new Date()): Promise<Digest[]> {
  // Staff only: field agents and funders have their own messages, disabled accounts get nothing,
  // and a view-only membership does not make a project "theirs".
  const users = await prisma.user.findMany({
    where: { role: { in: [...ROLES] }, disabledAt: null },
    orderBy: { email: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      projectMemberships: { where: { role: { not: "VIEWER" } }, select: { projectId: true } },
    },
  });
  const waiting = await prisma.interactionAck.groupBy({
    by: ["userId"],
    where: {
      acknowledgedAt: null,
      requiredAt: { lt: new Date(now.getTime() - ACK_REMINDER_DAYS * DAY_MS) },
      OR: users.map(({ id, role }) => ({
        userId: id,
        interaction: interactionVisibility({ id, role: staffRoleSchema.parse(role) }),
      })),
    },
    _count: { _all: true },
  });
  const counts = new Map(waiting.map((row) => [row.userId, row._count._all]));
  return users
    .map((user) => {
      const mine = new Set(user.projectMemberships.map((m) => m.projectId));
      return {
        userId: user.id,
        name: user.name,
        email: user.email,
        date: toDateOnly(today),
        alerts: alerts.filter((a) => user.role === "admin" || mine.has(a.projectId)),
        acknowledgementsWaiting: counts.get(user.id),
      };
    })
    .filter((digest) => digest.alerts.length > 0 || digest.acknowledgementsWaiting);
}

const DIGEST_PROJECTS_SHOWN = 5;
const acknowledgementMessage = (count: number) => count === 1
  ? "1 interaction needs your acknowledgement."
  : `${count} interactions need your acknowledgement.`;

/**
 * The inbox message for a digest: a first line that stands alone (it is what push shows), then one
 * "- " line per project. Kept under the 500 characters a message can hold.
 */
export function digestMessage(digest: Digest): string {
  const n = digest.alerts.length;
  const lines: string[] = [];
  if (digest.acknowledgementsWaiting) lines.push(acknowledgementMessage(digest.acknowledgementsWaiting));
  if (n) {
    const projectCount = n === 1 ? "1 project needs attention today." : `${n} projects need attention today.`;
    lines.push(lines.length ? `- ${projectCount}` : projectCount);
  }
  for (const alert of digest.alerts.slice(0, DIGEST_PROJECTS_SHOWN)) {
    const items = [
      ...alert.overdueMilestones.map((m) => `milestone "${m.title}" is overdue`),
      ...(alert.staleDays !== null ? [`no update for ${alert.staleDays} days`] : []),
      ...(alert.checksWaiting > 0 ? [`${alert.checksWaiting} update${alert.checksWaiting === 1 ? "" : "s"} waiting for a check`] : []),
    ];
    lines.push(`- ${alert.code} ${alert.name}: ${items.join(", ")}`);
  }
  if (n > DIGEST_PROJECTS_SHOWN) lines.push(`- and ${n - DIGEST_PROJECTS_SHOWN} more`);
  return lines.join("\n").slice(0, 500);
}

export function formatDigest(digest: Digest): string {
  const lines = [`Reminders for ${digest.name} on ${digest.date}:`];
  if (digest.acknowledgementsWaiting) lines.push(`- ${acknowledgementMessage(digest.acknowledgementsWaiting)}`);
  for (const alert of digest.alerts) {
    lines.push(`- ${alert.code} ${alert.name}`);
    for (const m of alert.overdueMilestones) lines.push(`  - Milestone "${m.title}" was due ${m.targetDate} and is not done`);
    if (alert.staleDays !== null) lines.push(`  - No progress update for ${alert.staleDays} days`);
    if (alert.checksWaiting > 0) lines.push(`  - ${alert.checksWaiting} field update(s) waiting for the first check`);
  }
  return lines.join("\n");
}

/**
 * Deliver a digest: it goes into the person's inbox (and from there by push and email when those
 * are set up, via the delivery worker). Repeats for the same day are ignored.
 */
export async function sendDigest(digest: Digest, db: Prisma.TransactionClient = prisma): Promise<boolean> {
  await notify(db, {
    userIds: [digest.userId],
    kind: "daily_digest",
    title: "Today's reminders",
    body: digestMessage(digest),
    url: "/dashboard",
    dedupeKey: `digest:${digest.date}`,
  });
  return true;
}

export interface ReminderRun {
  date: string;
  alerts: number;
  written: number;
  alreadyDone: number;
}

/**
 * The daily job. Each digest is stored as one audit_log row (entity "reminder_digest",
 * id "<userId>:<date>"), which is also what makes a second run on the same day do nothing.
 */
export async function runReminders(today: Date, log: (line: string) => void = console.log): Promise<ReminderRun> {
  const date = toDateOnly(today);
  const digests = await buildDigests(today, await findProjectAlerts(today));
  let written = 0;
  let alreadyDone = 0;

  await prisma.$transaction(async (tx) => {
    // Two workers starting together wait here instead of both writing.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reminders:${date}`}))`;
    for (const digest of digests) {
      const entityId = `${digest.userId}:${date}`;
      if (await tx.auditLog.count({ where: { entityType: "reminder_digest", entityId } })) {
        alreadyDone += 1;
        continue;
      }
      const sent = await sendDigest(digest, tx);
      await tx.auditLog.create({
        data: {
          actorId: null,
          entityType: "reminder_digest",
          entityId,
          action: "remind",
          afterJson: { ...digest, sent } as unknown as Prisma.InputJsonObject,
        },
      });
      log(formatDigest(digest) + (sent ? "\n  (sent to inbox)" : ""));
      written += 1;
    }
  });

  return { date, alerts: digests.length === 0 ? 0 : new Set(digests.flatMap((d) => d.alerts.map((a) => a.projectId))).size, written, alreadyDone };
}
