import { Prisma } from "@prisma/client";
import { MANAGER_ROLES, ROLES, hasRole, idSchema, toDateOnly } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { instalmentStatus, receivedByInstalment } from "@/modules/partners/instalments";
import { computeMilestoneStatus } from "@/modules/projects/status";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "@/modules/reports/dues";

const projectOption = { id: true, code: true, name: true } satisfies Prisma.ProjectSelect;
const zero = new Prisma.Decimal(0);

export async function listCalendar(user: AuthenticatedUser, projectId?: string) {
  assertHasRole(user, ROLES);
  if (projectId !== undefined) await assertProjectAccess(user, projectId, ROLES);
  const scope: Prisma.ProjectWhereInput = {
    ...staffProjectFilter(user),
    ...(projectId === undefined ? {} : { id: idSchema.parse(projectId) }),
  };
  const asOf = today();
  const [projects, milestones, activities, dues, instalments] = await Promise.all([
    prisma.project.findMany({ where: scope, select: projectOption, orderBy: { code: "asc" } }),
    prisma.milestone.findMany({
      where: { project: scope },
      select: { id: true, projectId: true, title: true, targetDate: true },
    }),
    prisma.activity.findMany({
      where: { archivedAt: null, dueDate: { not: null }, milestone: { project: scope } },
      select: { id: true, title: true, dueDate: true, milestone: { select: { projectId: true } } },
    }),
    prisma.reportDue.findMany({
      where: { cancelledAt: null, project: scope },
      include: { reportKind: { select: { key: true, label: true } } },
    }),
    hasRole(user, MANAGER_ROLES) ? prisma.grantInstalment.findMany({
      where: { cancelledAt: null, grant: { funding: { some: { project: scope } } } },
      select: {
        id: true, grantId: true, label: true, dueOn: true, amount: true, cancelledAt: true,
        grant: { select: {
          title: true,
          funding: { where: { project: scope }, select: { projectId: true } },
        } },
      },
    }) : [],
  ]);

  const [reportDues, receipts] = await Promise.all([
    toReportDueRows(dues, asOf),
    receivedByInstalment(instalments.map(({ id }) => id)),
  ]);

  return {
    today: toDateOnly(asOf),
    projects,
    milestones: milestones.map(({ targetDate, ...row }) => ({
      ...row, date: toDateOnly(targetDate), status: computeMilestoneStatus(targetDate, asOf),
    })),
    activities: activities.flatMap(({ dueDate, milestone, ...row }) => dueDate ? [{
      ...row, projectId: milestone.projectId, date: toDateOnly(dueDate),
    }] : []),
    reportDues,
    instalments: instalments.map((row) => ({
      id: row.id,
      grantId: row.grantId,
      grantTitle: row.grant.title,
      label: row.label,
      date: toDateOnly(row.dueOn),
      projectIds: row.grant.funding.map(({ projectId }) => projectId),
      status: instalmentStatus({ ...row, received: receipts.get(row.id) ?? zero, asOf }).status,
    })),
  };
}
