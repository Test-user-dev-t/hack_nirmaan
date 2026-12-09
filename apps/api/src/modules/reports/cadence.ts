import type { Prisma, ReportCadence } from "@prisma/client";
import { reportCadenceSchema, toDateOnly, type ReportCadenceDto, type ReportCadenceInput } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { AuthorizationError, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";

type Scope = { projectId: string; grantId?: never } | { grantId: string; projectId?: never };
const monthCounts = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 } as const;
const projectDates = { id: true, startDate: true, endDate: true, createdById: true } as const;
const replacedReason = "Replaced after a reporting cadence change.";

function monthDay(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

export function scheduledReportPeriods(cadence: ReportCadenceInput, start: Date, end: Date) {
  if (start > end) return [];
  const interval = monthCounts[cadence.frequency];
  const firstMonth = Math.floor(start.getUTCMonth() / interval) * interval;
  let boundary = monthDay(start.getUTCFullYear(), firstMonth, 1);
  const periods: { periodStart: Date; periodEnd: Date; dueOn: Date }[] = [];
  while (boundary <= end) {
    const year = boundary.getUTCFullYear();
    const month = boundary.getUTCMonth();
    const next = monthDay(year, month + interval, 1);
    const lastDay = monthDay(year, month + interval, 0);
    const periodEnd = end < lastDay ? end : lastDay;
    const dueMonth = periodEnd.getUTCMonth() + 1;
    const dueYear = periodEnd.getUTCFullYear();
    const cap = monthDay(dueYear, dueMonth + 1, 0).getUTCDate();
    periods.push({
      periodStart: start > boundary ? start : boundary,
      periodEnd,
      dueOn: monthDay(dueYear, dueMonth, Math.min(cadence.dayOfPeriod, cap)),
    });
    boundary = next;
  }
  return periods;
}

function dto(row: ReportCadence): ReportCadenceDto {
  const data = { id: row.id, frequency: row.frequency, dayOfPeriod: row.dayOfPeriod };
  return row.projectId !== null
    ? { ...data, projectId: row.projectId, grantId: null }
    : { ...data, grantId: row.grantId!, projectId: null };
}

async function lockSchedule(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('report-due-cadences'))`;
}

export async function assertGrantCadenceAccess(actor: AuthenticatedUser, grantId: string) {
  const grant = await prisma.donorGrant.findFirst({
    where: actor.role === "admin" ? { id: grantId } : {
      id: grantId,
      funding: { some: {}, every: { project: staffProjectFilter(actor) } },
    },
    select: { id: true },
  });
  if (!grant) throw new AuthorizationError("You do not have access to this grant's reporting cadence.");
}

export async function getReportCadence(scope: Scope): Promise<ReportCadenceDto | null> {
  const row = await prisma.reportCadence.findUnique({ where: scope });
  return row ? dto(row) : null;
}

async function getCadenceProjects(tx: Prisma.TransactionClient, cadence: ReportCadence) {
  if (cadence.projectId) {
    const project = await tx.project.findUniqueOrThrow({ where: { id: cadence.projectId }, select: projectDates });
    return [project];
  }
  const grant = await tx.donorGrant.findUniqueOrThrow({
    where: { id: cadence.grantId! },
    select: { startDate: true, endDate: true, funding: { select: { project: { select: projectDates } } } },
  });
  return grant.funding.map(({ project }) => ({
    ...project,
    startDate: grant.startDate > project.startDate ? grant.startDate : project.startDate,
    endDate: grant.endDate && grant.endDate < project.endDate ? grant.endDate : project.endDate,
  }));
}

function periodKey(row: { periodStart: Date; periodEnd: Date; dueOn: Date }): string {
  return [row.periodStart, row.periodEnd, row.dueOn].map(toDateOnly).join(":");
}

async function ensureDues(
  tx: Prisma.TransactionClient, cadence: ReportCadence, effectiveDate: Date, actorId: string | null,
  meta: AuditRequestMeta = {},
): Promise<number> {
  const projects = await getCadenceProjects(tx, cadence);
  const kind = await tx.reportKind.findUniqueOrThrow({ where: { key: "PROGRESS" }, select: { id: true } });
  let created = 0;
  for (const project of projects) {
    const scope = { projectId: project.id, grantId: cadence.grantId, kindId: kind.id };
    const dates = scheduledReportPeriods(cadence, project.startDate, project.endDate)
      .filter((period) => period.dueOn >= effectiveDate);
    const desired = new Set(dates.map(periodKey));
    const existing = await tx.reportDue.findMany({ where: { ...scope, dueOn: { gte: effectiveDate } } });
    const removed = new Set<string>();
    const autoRows = existing.filter((row) => !row.cancelledAt && !desired.has(periodKey(row)));
    if (actorId && autoRows.length) {
      const generated = await tx.auditLog.findMany({
        where: { entityType: "report_due", action: "generate", entityId: { in: autoRows.map((row) => row.id) } },
        select: { entityId: true },
      });
      const generatedIds = new Set(generated.map((row) => row.entityId));
      const published = await tx.reportIssue.findMany({
        where: { snapshot: { projectId: project.id } },
        select: { snapshot: { select: { periodStart: true, periodEnd: true } } },
      });
      for (const row of autoRows) {
        if (!generatedIds.has(row.id) || published.some(({ snapshot }) =>
          snapshot.periodStart <= row.periodStart && snapshot.periodEnd >= row.periodEnd
        )) continue;
        const cancelledAt = new Date();
        const updated = await tx.reportDue.updateMany({
          where: { id: row.id, cancelledAt: null },
          data: { cancelledAt, cancelledById: actorId, cancelReason: replacedReason },
        });
        if (!updated.count) continue;
        removed.add(row.id);
        await tx.auditLog.create({ data: {
          actorId, entityType: "report_due", entityId: row.id, action: "cancel", ...meta,
          afterJson: { cadenceId: cadence.id, reason: replacedReason, cancelledAt: cancelledAt.toISOString() },
        } });
      }
    }
    const present = new Set(existing.filter((row) =>
      !removed.has(row.id) && row.cancelReason !== replacedReason,
    ).map(periodKey));
    for (const period of dates) {
      if (present.has(periodKey(period))) continue;
      const row = await tx.reportDue.create({
        data: { ...scope, ...period, createdById: actorId ?? project.createdById },
      });
      await tx.auditLog.create({ data: {
        actorId, entityType: "report_due", entityId: row.id, action: "generate", ...meta,
        afterJson: {
          ...scope, cadenceId: cadence.id, periodStart: toDateOnly(period.periodStart),
          periodEnd: toDateOnly(period.periodEnd), dueOn: toDateOnly(period.dueOn),
        },
      } });
      created += 1;
    }
  }
  return created;
}

export async function setReportCadence(
  actor: AuthenticatedUser, scope: Scope, input: unknown, meta: AuditRequestMeta,
): Promise<{ cadence: ReportCadenceDto; duesCreated: number }> {
  const data = reportCadenceSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await lockSchedule(tx);
    if (scope.projectId && !(await tx.project.count({ where: { id: scope.projectId } }))) {
      throw new ApiError(404, "not_found", "Project not found.");
    }
    const before = await tx.reportCadence.findUnique({ where: scope });
    const changed = !before || before.frequency !== data.frequency || before.dayOfPeriod !== data.dayOfPeriod;
    const row = changed ? await tx.reportCadence.upsert({
      where: scope, create: { ...scope, ...data }, update: data,
    }) : before;
    const cadence = dto(row);
    if (changed) {
      await tx.auditLog.create({ data: {
        actorId: actor.id, entityType: "report_cadence", entityId: row.id, action: before ? "change" : "create",
        ...(before ? { beforeJson: { ...dto(before) } } : {}), afterJson: { ...cadence }, ...meta,
      } });
    }
    const duesCreated = await ensureDues(tx, row, today(row.updatedAt), actor.id, meta);
    return { cadence, duesCreated };
  }, { timeout: 30_000 });
}

/** Also picks up cadences copied when an approved proposal is converted to a project. */
export async function fillReportCadences(): Promise<number> {
  const cadences = await prisma.reportCadence.findMany({ select: { id: true } });
  let created = 0;
  for (const { id } of cadences) {
    created += await prisma.$transaction(async (tx) => {
      await lockSchedule(tx);
      const cadence = await tx.reportCadence.findUnique({ where: { id } });
      return cadence ? ensureDues(tx, cadence, today(cadence.updatedAt), null) : 0;
    }, { timeout: 30_000 });
  }
  return created;
}
