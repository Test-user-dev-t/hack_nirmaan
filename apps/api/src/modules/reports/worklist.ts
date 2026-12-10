import type { Prisma } from "@prisma/client";
import { REPORT_ROLES, toDateOnly, type ReportDueRow } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "./dues";

type Period = Pick<ReportDueRow, "projectId" | "periodStart" | "periodEnd">;

export const reportPeriodKey = (period: Period): string =>
  JSON.stringify([period.projectId, period.periodStart, period.periodEnd]);

export function reportWorkGroup(due: ReportDueRow, ready: boolean) {
  if (due.status === "met" || due.status === "cancelled") return "closed";
  if (ready) return "ready";
  if (due.daysUntilDue !== null && due.daysUntilDue < 0) return "overdue";
  return due.daysUntilDue !== null && due.daysUntilDue <= 7 ? "dueSoon" : "upcoming";
}

export function funderProjects(partnerId: string): Prisma.ProjectWhereInput {
  return { funding: { some: { grant: { partnerId } } } };
}

/** The funder version also includes issued obligations for its timeline. */
export async function listReportWork(user: AuthenticatedUser | null | undefined, partnerId?: string) {
  assertHasRole(user, REPORT_ROLES);
  const project = { ...staffProjectFilter(user), ...(partnerId ? funderProjects(partnerId) : {}) };
  const dues = await prisma.reportDue.findMany({
    where: {
      project,
      cancelledAt: null,
      ...(partnerId ? { OR: [{ grantId: null }, { grant: { partnerId } }] } : {}),
    },
    include: {
      reportKind: { select: { key: true, label: true } },
      project: { select: { name: true, code: true } },
      grant: { select: { title: true, partner: { select: { name: true } } } },
    },
    orderBy: [{ dueOn: "asc" }, { id: "asc" }],
  });
  const asOf = today();
  const rows = await toReportDueRows(dues, asOf);
  const open = rows.filter((due) => due.status !== "met");
  const snapshots = open.length ? await prisma.reportSnapshot.findMany({
    where: {
      issue: null,
      projectId: { in: [...new Set(open.map((due) => due.projectId))] },
    },
    orderBy: [{ versionNo: "desc" }, { id: "asc" }],
    select: { id: true, projectId: true, periodStart: true, periodEnd: true, versionNo: true },
  }) : [];
  const newest = new Map<string, { id: string; versionNo: number }>();
  for (const snapshot of snapshots) {
    const key = reportPeriodKey({ ...snapshot, periodStart: toDateOnly(snapshot.periodStart), periodEnd: toDateOnly(snapshot.periodEnd) });
    if (!newest.has(key)) newest.set(key, { id: snapshot.id, versionNo: snapshot.versionNo });
  }
  return {
    asOf: toDateOnly(asOf),
    dues: rows.flatMap((due, index) => {
      if (!partnerId && due.status === "met") return [];
      const source = dues[index]!;
      const draft = due.status === "met" ? null : newest.get(reportPeriodKey(due)) ?? null;
      return [{
        ...due,
        projectName: source.project.name,
        projectCode: source.project.code,
        grantTitle: source.grant?.title ?? null,
        funderName: source.grant?.partner.name ?? null,
        draft,
        group: reportWorkGroup(due, draft !== null),
      }];
    }),
  };
}
