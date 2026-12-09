import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { synchronizeReportSchedules } from "@/modules/reports/cadence";
import { toReportDueRows } from "@/modules/reports/dues";
import { lockReportProject } from "@/modules/reports/project-lock";
import { notify } from "./service";

const DAY = 86_400_000;
const dueDetails = {
  include: { reportKind: { select: { key: true, label: true } } },
} satisfies Prisma.ReportDueFindManyArgs;

function dueWindow(asOf: Date): Prisma.ReportDueWhereInput {
  return {
    cancelledAt: null,
    OR: [
      { dueOn: { lt: asOf } },
      { dueOn: { in: [2, 7].map((days) => new Date(asOf.getTime() + days * DAY)) } },
    ],
  };
}

async function remindProject(projectId: string, asOf: Date): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await lockReportProject(tx, projectId);
    const dues = await tx.reportDue.findMany({ where: { projectId, ...dueWindow(asOf) }, ...dueDetails });
    const open = (await toReportDueRows(dues, asOf, tx)).filter((due) => due.daysUntilDue !== null);
    if (!open.length) return 0;
    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        code: true,
        members: {
          where: {
            role: { not: "VIEWER" }, siteId: null,
            user: { disabledAt: null, role: { in: ["ops", "partnership"] } },
          },
          select: { userId: true },
        },
      },
    });
    let written = 0;
    for (const due of open) {
      const overdue = due.status === "overdue";
      const phase = overdue ? "overdue" : String(due.daysUntilDue);
      const count = await notify(tx, {
        userIds: project.members.map(({ userId }) => userId),
        kind: "daily_digest",
        title: overdue ? "Donor report overdue" : `Donor report due in ${due.daysUntilDue} days`,
        body: `${project.code}: ${due.kindLabel} for ${due.periodStart} to ${due.periodEnd} was scheduled for ${due.dueOn}.`,
        projectId,
        url: `/projects/${projectId}?tab=reports`,
        dedupeKey: `report-due:${due.id}:${phase}`,
      });
      if (count > 0) {
        await writeAudit(tx, {
          actorId: null, entityType: "report_due", entityId: due.id, action: "remind",
          after: { projectId, phase, recipientCount: count },
        });
        written += count;
      }
    }
    return written;
  });
}

/** One notification per due, recipient and milestone (7 days, 2 days, or overdue). */
export async function runReportReminders(asOf: Date): Promise<number> {
  await synchronizeReportSchedules(asOf);
  const projects = await prisma.reportDue.findMany({
    where: dueWindow(asOf), distinct: ["projectId"], select: { projectId: true },
  });
  let notifications = 0;
  for (const { projectId } of projects) notifications += await remindProject(projectId, asOf);
  return notifications;
}
