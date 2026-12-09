import { financialYearForDate, parseDateOnly, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { today } from "@/modules/projects/today";
import { fillReportCadences } from "./cadence";
import { toReportDueRows } from "./dues";

const DAY_MS = 86_400_000;

export async function remindReportDues(asOf: Date = today()): Promise<number> {
  const candidates = await prisma.reportDue.findMany({
    where: {
      cancelledAt: null,
      OR: [
        { dueOn: { lt: asOf } },
        { dueOn: { in: [2, 7].map((days) => new Date(asOf.getTime() + days * DAY_MS)) } },
      ],
    },
    include: { reportKind: { select: { key: true, label: true } } },
  });
  const dues = await toReportDueRows(candidates, asOf);
  let written = 0;
  for (const due of dues) {
    const days = due.daysUntilDue;
    if (days === null) continue;
    const overdue = days < 0;
    const stage = overdue ? "overdue" : `due-in-${days}`;
    const title = overdue ? "Donor report overdue" : `Donor report due in ${days} days`;
    written += await prisma.$transaction(async (tx) => {
      const members = await tx.projectMember.findMany({
        where: { projectId: due.projectId, role: { not: "VIEWER" }, user: { role: { in: ["ops", "partnership"] }, disabledAt: null } },
        select: { userId: true },
      });
      const count = await notify(tx, {
        userIds: members.map(({ userId }) => userId),
        kind: "daily_digest",
        title,
        body: `A donor report for ${due.periodStart} to ${due.periodEnd} is due on ${due.dueOn}.`,
        url: `/reports?fy=${financialYearForDate(parseDateOnly(due.periodEnd))}`,
        projectId: due.projectId,
        dedupeKey: `report-due:${due.id}:${stage}`,
      });
      if (count) {
        await tx.auditLog.create({ data: {
          entityType: "report_due", entityId: due.id, action: "remind",
          afterJson: { projectId: due.projectId, stage, date: toDateOnly(asOf), recipients: count },
        } });
      }
      return count;
    });
  }
  return written;
}

/** Called once per day by the reminders worker. */
export async function runReportMaintenance(asOf: Date = today()) {
  const duesCreated = await fillReportCadences();
  const remindersCreated = await remindReportDues(asOf);
  return { duesCreated, remindersCreated };
}
