import type { Prisma } from "@prisma/client";
import {
  REPORT_DUE_SOON_DAYS,
  ROLES,
  cancelPlanSchema,
  idSchema,
  reportDueSchema,
  toDateOnly,
  type ReportDueRow,
  type ReportDueStatus,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { lockReportProject } from "./project-lock";
import { today } from "@/modules/projects/today";

const DAY_MS = 86_400_000;

interface DueInput {
  id: string;
  projectId: string;
  grantId: string | null;
  reportKind: { key: string; label: string };
  periodStart: Date;
  periodEnd: Date;
  dueOn: Date;
  cancelledAt: Date | null;
  cancelReason: string | null;
}

/** Sending or issuing a report that covers the whole period meets the obligation. */
export async function toReportDueRows(
  dues: readonly DueInput[],
  asOf: Date = today(),
  db: Pick<Prisma.TransactionClient, "reportSnapshot"> = prisma
): Promise<ReportDueRow[]> {
  const projectIds = [...new Set(dues.map((due) => due.projectId))];
  const reports = projectIds.length
    ? await db.reportSnapshot.findMany({
        where: {
          projectId: { in: projectIds },
          OR: [{ sentToDonorAt: { not: null } }, { issue: { isNot: null } }],
        },
        select: { id: true, projectId: true, periodStart: true, periodEnd: true, sentToDonorAt: true, issue: { select: { issuedAt: true } } },
      })
    : [];
  const covers = reports.flatMap(({ sentToDonorAt, issue, ...row }) => {
    const sent = sentToDonorAt?.getTime() ?? Infinity;
    const issued = issue?.issuedAt.getTime() ?? Infinity;
    const at = Math.min(sent, issued);
    return Number.isFinite(at) ? [{ ...row, at }] : [];
  }).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

  return dues.map((due) => {
    const cover = covers.find(
      (row) =>
        row.projectId === due.projectId &&
        row.periodStart <= due.periodStart &&
        row.periodEnd >= due.periodEnd
    );
    const days = Math.round((due.dueOn.getTime() - asOf.getTime()) / DAY_MS);
    let status: ReportDueStatus;
    if (due.cancelledAt) status = "cancelled";
    else if (cover) status = "met";
    else if (days < 0) status = "overdue";
    else status = days <= REPORT_DUE_SOON_DAYS ? "due_soon" : "upcoming";
    return {
      id: due.id,
      projectId: due.projectId,
      grantId: due.grantId,
      kind: due.reportKind.key,
      kindLabel: due.reportKind.label,
      periodStart: toDateOnly(due.periodStart),
      periodEnd: toDateOnly(due.periodEnd),
      dueOn: toDateOnly(due.dueOn),
      status,
      daysUntilDue: status === "met" || status === "cancelled" ? null : days,
      metBy: cover ? { snapshotId: cover.id, issuedAt: new Date(cover.at).toISOString() } : null,
      cancelledAt: due.cancelledAt?.toISOString() ?? null,
      cancelReason: due.cancelReason,
    };
  });
}

/** Reports the funder expects for one project, soonest first. Any staff member of the project may read. */
export async function listReportDues(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<{ dues: ReportDueRow[] }> {
  await assertProjectAccess(user, projectId, ROLES);
  const rows = await prisma.reportDue.findMany({
    where: { projectId: idSchema.parse(projectId) },
    orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }],
    include: { reportKind: { select: { key: true, label: true } } },
  });
  return { dues: await toReportDueRows(rows) };
}

/** Record that a funder expects a report. Setting funder obligations is a manager task. */
export async function addReportDue(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, ["partnership"]);
  const id = idSchema.parse(projectId);
  const data = reportDueSchema.strict().parse(input);
  if (data.grantId && !(await prisma.projectFunding.count({ where: { projectId: id, grantId: data.grantId } }))) {
    throw new ProjectInputError("This grant does not fund this project.", "grantId");
  }
  const kind = await prisma.reportKind.findFirst({ where: { key: data.kind, archivedAt: null }, select: { id: true } });
  if (!kind) throw new ProjectInputError("Choose one of the available report kinds.", "kind");
  const { kind: kindKey, ...dates } = data;
  return prisma.$transaction(async (tx) => {
    await lockReportProject(tx, id);
    const row = await tx.reportDue.create({ data: { ...dates, kindId: kind.id, projectId: id, createdById: actor.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "report_due",
      entityId: row.id,
      action: "create",
      after: {
        projectId: id,
        grantId: data.grantId,
        kind: kindKey,
        periodStart: toDateOnly(data.periodStart),
        periodEnd: toDateOnly(data.periodEnd),
        dueOn: toDateOnly(data.dueOn),
      },
      ...meta,
    });
    return { id: row.id };
  });
}

/** Withdraw an expected report (for example the funder dropped it). Needs a reason. */
export async function cancelReportDue(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  dueId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; cancelledAt: string }> {
  const actor = await assertProjectAccess(user, projectId, ["partnership"]);
  const pid = idSchema.parse(projectId);
  const id = idSchema.parse(dueId);
  const data = cancelPlanSchema.strict().parse(input);

  return prisma.$transaction(async (tx) => {
    await lockReportProject(tx, pid);
    const row = await tx.reportDue.findFirst({ where: { id, projectId: pid } });
    if (!row) throw new ApiError(404, "not_found", "Report due date not found.");
    if (row.cancelledAt) throw new ApiError(409, "conflict", "This report due date is already cancelled.");
    const now = new Date();
    await tx.reportDue.update({ where: { id }, data: { cancelledAt: now, cancelReason: data.reason, cancelledById: actor.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "report_due",
      entityId: id,
      action: "cancel",
      before: { kindId: row.kindId, dueOn: toDateOnly(row.dueOn) },
      after: { cancelledAt: now.toISOString(), reason: data.reason },
      ...meta,
    });
    return { id, cancelledAt: now.toISOString() };
  });
}
