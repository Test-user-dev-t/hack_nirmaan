import { Prisma } from "@prisma/client";
import { formatDate, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { instalmentStatus, receivedByInstalment } from "@/modules/partners/instalments";
import { toReportDueRows } from "@/modules/reports/dues";
import { notify, type NotifyInput } from "./service";

const DAY_MS = 86_400_000;
const ZERO = new Prisma.Decimal(0);
const partnershipMembers = {
  where: { role: "PARTNERSHIP_MANAGER", user: { role: "partnership", disabledAt: null } },
  select: { userId: true },
} satisfies Prisma.Project$membersArgs;

async function instalmentReminders(asOf: Date, day: string): Promise<NotifyInput[]> {
  const instalments = await prisma.grantInstalment.findMany({
    where: {
      dueOn: { lt: asOf },
      cancelledAt: null,
      grant: { funding: { some: { project: { status: "ACTIVE", members: { some: partnershipMembers.where } } } } },
    },
    select: {
      id: true, grantId: true, amount: true, dueOn: true, cancelledAt: true,
      grant: {
        select: {
          funding: {
            where: { project: { status: "ACTIVE" } },
            select: { project: { select: { members: partnershipMembers } } },
          },
        },
      },
    },
  });
  const receipts = await receivedByInstalment(instalments.map(({ id }) => id));
  return instalments.flatMap((instalment) => {
    const received = receipts.get(instalment.id) ?? ZERO;
    if (instalmentStatus({ ...instalment, received, asOf }).status !== "overdue") return [];
    return [{
      userIds: instalment.grant.funding.flatMap(({ project }) => project.members.map(({ userId }) => userId)),
      kind: "grant_instalment_overdue",
      title: "A grant instalment is overdue",
      body: `A payment due on ${formatDate(instalment.dueOn)} is still outstanding.`,
      url: `/grants/${encodeURIComponent(instalment.grantId)}`,
      dedupeKey: `grant-instalment-overdue:${instalment.id}:${day}`,
    }];
  });
}

async function reportReminders(asOf: Date, day: string): Promise<NotifyInput[]> {
  const dateIn = (days: number) => new Date(asOf.getTime() + days * DAY_MS);
  const dues = await prisma.reportDue.findMany({
    where: {
      cancelledAt: null,
      project: { status: "ACTIVE", members: { some: partnershipMembers.where } },
      OR: [{ dueOn: { lt: asOf } }, { dueOn: { in: [dateIn(2), dateIn(7)] } }],
    },
    include: {
      reportKind: { select: { key: true, label: true } },
      project: { select: { code: true, members: partnershipMembers } },
    },
  });
  const byId = new Map(dues.map((due) => [due.id, due.project]));
  const rows = await toReportDueRows(dues, asOf);
  return rows.flatMap((due) => {
    const project = byId.get(due.id);
    if (!project || due.daysUntilDue === null) return [];
    const overdue = due.status === "overdue";
    return [{
      userIds: project.members.map(({ userId }) => userId),
      kind: overdue ? "report_overdue" : "report_due_soon",
      title: overdue ? "A report is overdue" : `A report is due in ${due.daysUntilDue} days`,
      body: `A report for ${project.code} is ${overdue ? "past its due date of" : "due on"} ${formatDate(due.dueOn)}.`,
      url: `/projects/${encodeURIComponent(due.projectId)}?tab=reports`,
      projectId: due.projectId,
      dedupeKey: `report-deadline:${due.id}:${day}`,
    }];
  });
}

/** Generate inbox events during the existing daily worker run. The inbox's unique key handles concurrent workers. */
export async function notifyDeadlines(asOf: Date): Promise<void> {
  const day = toDateOnly(asOf);
  const [instalments, reports] = await Promise.all([instalmentReminders(asOf, day), reportReminders(asOf, day)]);
  for (const input of [...instalments, ...reports]) {
    await prisma.$transaction(async (tx) => {
      const written = await notify(tx, input);
      if (written === 0) return;
      await tx.auditLog.create({
        data: {
          entityType: "notification",
          entityId: input.dedupeKey,
          action: "create",
          afterJson: { kind: input.kind, written },
        },
      });
    });
  }
}
