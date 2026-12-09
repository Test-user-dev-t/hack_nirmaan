import { randomUUID } from "node:crypto";
import type { Prisma, ReportingFrequency } from "@prisma/client";
import { toDateOnly, type ReportCadence } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "./dues";
import { lockReportProject } from "./project-lock";

const DAY = 86_400_000;
const REPLACED = "Replaced by the reporting cadence.";
const monthsPerPeriod: Record<ReportingFrequency, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

const dateFields = { startDate: true, endDate: true, frequency: true, dayOfPeriod: true } as const;
type CadenceFields = { frequency: ReportingFrequency | null; dayOfPeriod: number | null };
type Period = { grantId: string | null; periodStart: Date; periodEnd: Date; dueOn: Date };
type Audit = AuditRequestMeta & { actorId: string | null };

function cadenceOf(row: CadenceFields): ReportCadence | null {
  return row.frequency && row.dayOfPeriod !== null ? { frequency: row.frequency, dayOfPeriod: row.dayOfPeriod } : null;
}

function monthStart(year: number, month: number): number {
  const day = new Date(0);
  return day.setUTCFullYear(year, month, 1);
}

function periods(cadence: ReportCadence, grantId: string | null, starts: Date, ends: Date): Period[] {
  const months = monthsPerPeriod[cadence.frequency];
  const year = starts.getUTCFullYear();
  const end = ends.getTime();
  let month = Math.floor(starts.getUTCMonth() / months) * months;
  const rows: Period[] = [];
  // Cadence days are reporting cutoffs. The next report starts where the previous one ended.
  for (let cursor = starts.getTime(); cursor <= end; month += months) {
    const start = monthStart(year, month);
    const dueOn = Math.min(monthStart(year, month + months) - DAY, start + (cadence.dayOfPeriod - 1) * DAY);
    if (dueOn < cursor) continue;
    const periodEnd = Math.min(end, dueOn);
    rows.push({ grantId, periodStart: new Date(cursor), periodEnd: new Date(periodEnd), dueOn: new Date(dueOn) });
    cursor = periodEnd + DAY;
  }
  return rows;
}

function dueKey(period: Period): string {
  return [period.grantId ?? "", period.periodStart.getTime(), period.periodEnd.getTime(), period.dueOn.getTime()].join(":");
}

function cadenceFields(cadence: ReportCadence | null): CadenceFields {
  return { frequency: cadence?.frequency ?? null, dayOfPeriod: cadence?.dayOfPeriod ?? null };
}

function projectPlan(project: {
  startDate: Date;
  endDate: Date;
  funding: { grantId: string; grant: CadenceFields & { startDate: Date; endDate: Date | null } }[];
} & CadenceFields): Period[] {
  const override = cadenceOf(project);
  if (!project.funding.length) return override ? periods(override, null, project.startDate, project.endDate) : [];
  return project.funding.flatMap(({ grantId, grant }) => {
    const cadence = override ?? cadenceOf(grant);
    if (!cadence) return [];
    const start = grant.startDate > project.startDate ? grant.startDate : project.startDate;
    const end = grant.endDate && grant.endDate < project.endDate ? grant.endDate : project.endDate;
    return periods(cadence, grantId, start, end);
  });
}

async function supersedeFutureDues(
  tx: Prisma.TransactionClient,
  dues: Parameters<typeof toReportDueRows>[0],
  asOf: Date,
  audit: Audit
): Promise<void> {
  const rows = await toReportDueRows(dues, asOf, tx);
  const obsolete = rows.filter((due) => due.status !== "met").map((due) => due.id);
  if (!obsolete.length) return;
  const cancelledAt = new Date();
  await tx.reportDue.updateMany({
    where: { id: { in: obsolete }, cancelledAt: null },
    data: { cancelledAt, cancelReason: REPLACED, cancelledById: audit.actorId },
  });
  await tx.auditLog.createMany({ data: obsolete.map((entityId) => ({
    ...audit, entityId, entityType: "report_due", action: "cancel",
    afterJson: { reason: REPLACED, cancelledAt: cancelledAt.toISOString() },
  })) });
}

/** Caller holds the project row lock. The dues and their audit history commit together. */
async function reconcileDues(tx: Prisma.TransactionClient, projectId: string, asOf: Date, audit: Audit): Promise<number> {
  const project = await tx.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      ...dateFields,
      createdById: true,
      funding: { select: { grantId: true, grant: { select: dateFields } } },
    },
  });
  const plan = projectPlan(project);
  const existing = await tx.reportDue.findMany({
    where: { projectId },
    include: { reportKind: { select: { key: true, label: true } } },
  });
  const wanted = new Set(plan.map(dueKey));
  const candidates = existing.filter((due) => due.dueOn >= asOf && !due.cancelledAt && !wanted.has(dueKey(due)));
  if (candidates.length) {
    const generated = await tx.auditLog.findMany({
      where: { entityType: "report_due", action: "generate", entityId: { in: candidates.map((due) => due.id) } },
      select: { entityId: true },
    });
    const ids = new Set(generated.map((row) => row.entityId));
    await supersedeFutureDues(tx, candidates.filter((due) => ids.has(due.id)), asOf, audit);
  }
  const retained = new Set(existing.filter((due) => !due.cancelledAt || due.cancelReason !== REPLACED).map(dueKey));
  const missing = plan.filter((due) => !retained.has(dueKey(due)));
  if (!missing.length) return 0;
  const kind = await tx.reportKind.findFirst({ where: { key: "PROGRESS", archivedAt: null }, select: { id: true } })
    ?? await tx.reportKind.findFirst({ where: { archivedAt: null }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } });
  if (!kind) throw new ApiError(409, "conflict", "An active report kind is required to schedule reports.");
  const rows = missing.map((period) => ({
    ...period,
    id: randomUUID(),
    projectId,
    kindId: kind.id,
    createdById: audit.actorId ?? project.createdById,
  }));
  await tx.reportDue.createMany({ data: rows });
  await tx.auditLog.createMany({ data: rows.map((row) => ({
    ...audit, entityId: row.id, entityType: "report_due", action: "generate",
    afterJson: {
      projectId, grantId: row.grantId, kindId: row.kindId, periodStart: toDateOnly(row.periodStart),
      periodEnd: toDateOnly(row.periodEnd), dueOn: toDateOnly(row.dueOn),
    },
  })) });
  return rows.length;
}

export async function getProjectCadence(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      frequency: true, dayOfPeriod: true,
      funding: { select: { grantId: true, grant: { select: { frequency: true, dayOfPeriod: true } } } },
    },
  });
  if (!project) throw new ApiError(404, "not_found", "Project not found.");
  const cadence = cadenceOf(project);
  return { cadence, grants: project.funding.map(({ grantId, grant }) => ({
    grantId, cadence: cadenceOf(grant), effectiveCadence: cadence ?? cadenceOf(grant),
  })) };
}

export async function setProjectCadence(
  actor: AuthenticatedUser, projectId: string, cadence: ReportCadence | null, meta: AuditRequestMeta
) {
  return prisma.$transaction(async (tx) => {
    await lockReportProject(tx, projectId);
    const before = await tx.project.findUniqueOrThrow({ where: { id: projectId }, select: { frequency: true, dayOfPeriod: true } });
    const after = cadenceFields(cadence);
    if (before.frequency !== after.frequency || before.dayOfPeriod !== after.dayOfPeriod) {
      await tx.project.update({ where: { id: projectId }, data: after });
      await writeAudit(tx, { actorId: actor.id, entityType: "project", entityId: projectId, action: "change", before, after, ...meta });
    }
    const generated = await reconcileDues(tx, projectId, today(), { actorId: actor.id, ...meta });
    return { cadence, generated };
  });
}

export async function assertGrantCadenceAccess(
  actor: AuthenticatedUser,
  grantId: string,
  write: boolean,
  db: Pick<Prisma.TransactionClient, "projectFunding"> = prisma
) {
  if (actor.role === "admin" && !write) return;
  const [total, visible] = await Promise.all([
    db.projectFunding.count({ where: { grantId } }),
    db.projectFunding.count({ where: { grantId, project: staffProjectFilter(actor) } }),
  ]);
  // Partnership already manages grants before they are linked to projects.
  if (total === 0 && actor.role === "partnership") return;
  if (!visible || (write && visible !== total)) {
    throw new AuthorizationError("You do not have access to this grant's reporting cadence.", 403);
  }
}

export async function getGrantCadence(grantId: string) {
  const grant = await prisma.donorGrant.findUnique({ where: { id: grantId }, select: { frequency: true, dayOfPeriod: true } });
  if (!grant) throw new ApiError(404, "not_found", "Grant not found.");
  return { cadence: cadenceOf(grant) };
}

export async function setGrantCadence(
  actor: AuthenticatedUser, grantId: string, cadence: ReportCadence | null, meta: AuditRequestMeta
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "donor_grant" WHERE id = ${grantId} FOR UPDATE`;
    await assertGrantCadenceAccess(actor, grantId, true, tx);
    const grant = await tx.donorGrant.findUnique({
      where: { id: grantId },
      select: { frequency: true, dayOfPeriod: true, funding: { orderBy: { projectId: "asc" }, select: { projectId: true } } },
    });
    if (!grant) throw new ApiError(404, "not_found", "Grant not found.");
    const { funding, ...before } = grant;
    const after = cadenceFields(cadence);
    if (before.frequency !== after.frequency || before.dayOfPeriod !== after.dayOfPeriod) {
      await tx.donorGrant.update({ where: { id: grantId }, data: after });
      await writeAudit(tx, { actorId: actor.id, entityType: "donor_grant", entityId: grantId, action: "change", before, after, ...meta });
    }
    let generated = 0;
    for (const { projectId } of funding) {
      await lockReportProject(tx, projectId);
      generated += await reconcileDues(tx, projectId, today(), { actorId: actor.id, ...meta });
    }
    return { cadence, generated };
  });
}

/** Pick up cadence copied by project conversion and grants linked after their cadence was set. */
export async function synchronizeReportSchedules(asOf: Date): Promise<void> {
  const projects = await prisma.project.findMany({
    where: { OR: [{ frequency: { not: null } }, { funding: { some: { grant: { frequency: { not: null } } } } }] },
    select: { id: true },
  });
  for (const { id } of projects) {
    await prisma.$transaction(async (tx) => {
      await lockReportProject(tx, id);
      await reconcileDues(tx, id, asOf, { actorId: null });
    });
  }
}
