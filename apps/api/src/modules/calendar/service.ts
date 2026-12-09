import { Prisma } from "@prisma/client";
import { PARTNERSHIP_VIEW_ROLES, ROLES, calendarQuerySchema, toDateOnly, type CalendarItem } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, hasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { instalmentStatus, receivedByInstalment } from "@/modules/partners/instalments";
import { countableSubmissions, isMilestoneDone, summarizeApproved } from "@/modules/progress/approved-data";
import { computeMilestoneStatus } from "@/modules/projects/status";
import { today } from "@/modules/projects/today";
import { toReportDueRows } from "@/modules/reports/dues";
import { latestTaskEvent, taskParticipantFilter } from "@/modules/tasks/service";

type CalendarRange = { gte: Date; lte: Date };
type ProjectFilter = Prisma.ProjectWhereInput;
const projectFields = { select: { id: true, name: true } } as const;

function projectItem(project: { id: string; name: string }) {
  return { projectId: project.id, projectName: project.name };
}

const projectLink = (projectId: string, tab: "reports" | "milestones") =>
  `/projects/${encodeURIComponent(projectId)}?tab=${tab}`;

async function reports(project: ProjectFilter, range: CalendarRange, asOf: Date): Promise<CalendarItem[]> {
  const rows = await prisma.reportDue.findMany({
    where: { project, dueOn: range },
    include: { project: projectFields, reportKind: { select: { key: true, label: true } } },
  });
  const projects = new Map(rows.map((row) => [row.projectId, row.project]));
  return (await toReportDueRows(rows, asOf)).map((row) => ({
    id: row.id,
    date: row.dueOn,
    kind: "REPORT_DUE",
    title: row.kindLabel,
    ...projectItem(projects.get(row.projectId)!),
    status: row.status,
    href: projectLink(row.projectId, "reports"),
  }));
}

async function instalments(project: ProjectFilter, range: CalendarRange, asOf: Date): Promise<CalendarItem[]> {
  const rows = await prisma.grantInstalment.findMany({
    where: { grant: { funding: { some: { project } } }, dueOn: range },
    include: { grant: { select: { funding: { where: { project }, select: { project: projectFields } } } } },
  });
  const received = await receivedByInstalment(rows.map((row) => row.id));
  return rows.flatMap((row) => {
    const { status } = instalmentStatus({
      ...row,
      received: received.get(row.id) ?? new Prisma.Decimal(0),
      asOf,
    });
    // One event per reachable funded project. The date and status are grant-wide.
    return row.grant.funding.map(({ project: fundedProject }) => ({
      id: `${row.id}:${fundedProject.id}`,
      date: toDateOnly(row.dueOn),
      kind: "INSTALMENT",
      title: row.label,
      ...projectItem(fundedProject),
      status,
      href: `/grants/${encodeURIComponent(row.grantId)}`,
    }));
  });
}

async function milestonesAndActivities(project: ProjectFilter, range: CalendarRange, asOf: Date): Promise<CalendarItem[]> {
  const [milestones, activities] = await Promise.all([
    prisma.milestone.findMany({
      where: { project, targetDate: range },
      include: {
        project: projectFields,
        activities: { where: { archivedAt: null }, select: { id: true } },
      },
    }),
    prisma.activity.findMany({
      where: { archivedAt: null, dueDate: range, milestone: { project } },
      include: { milestone: { select: { project: projectFields } } },
    }),
  ]);

  const projectIds = new Set([
    ...milestones.filter((row) => row.activities.length).map((row) => row.projectId),
    ...activities.map((row) => row.milestone.project.id),
  ]);
  const states = new Map(await Promise.all([...projectIds].map(async (id) => {
    const submitted = await countableSubmissions(id);
    return [id, summarizeApproved(submitted, []).activityStates] as const;
  })));

  return [
    ...milestones.map((row): CalendarItem => ({
      id: row.id,
      date: toDateOnly(row.targetDate),
      kind: "MILESTONE",
      title: row.title,
      ...projectItem(row.project),
      status: isMilestoneDone(row.activities.map((activity) => activity.id), states.get(row.projectId) ?? new Map())
        ? "done"
        : computeMilestoneStatus(row.targetDate, asOf),
      href: projectLink(row.projectId, "milestones"),
    })),
    ...activities.flatMap((row): CalendarItem[] => {
      if (!row.dueDate) return [];
      const activityProject = row.milestone.project;
      return [{
        id: row.id,
        date: toDateOnly(row.dueDate),
        kind: "ACTIVITY",
        title: row.title,
        ...projectItem(activityProject),
        status: states.get(activityProject.id)?.get(row.id) ?? "NOT_STARTED",
        href: projectLink(activityProject.id, "milestones"),
      }];
    }),
  ];
}

async function tasks(user: AuthenticatedUser, project: ProjectFilter, range: CalendarRange): Promise<CalendarItem[]> {
  const rows = await prisma.task.findMany({
    where: { ...taskParticipantFilter(user.id), project, dueDate: range },
    include: { project: projectFields, events: latestTaskEvent },
  });
  return rows.map((row) => {
    const scope = row.assigneeId === user.id ? "assigned" : "created";
    return {
      id: row.id,
      date: toDateOnly(row.dueDate),
      kind: "TASK",
      title: row.title,
      ...projectItem(row.project),
      status: row.events[0]?.status ?? "TODO",
      href: `/tasks?scope=${scope}&projectId=${encodeURIComponent(row.projectId)}`,
    };
  });
}

export async function listCalendar(user: AuthenticatedUser, input: unknown): Promise<{ items: CalendarItem[] }> {
  assertHasRole(user, ROLES);
  const project = staffProjectFilter(user);
  const { from, to } = calendarQuerySchema.parse(input);
  const range = { gte: from, lte: to };
  const asOf = today();

  const groups = await Promise.all([
    reports(project, range, asOf),
    hasRole(user, PARTNERSHIP_VIEW_ROLES) ? instalments(project, range, asOf) : [],
    milestonesAndActivities(project, range, asOf),
    tasks(user, project, range),
  ]);
  const items = groups.flat().sort((a, b) =>
    a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id)
  );
  return { items };
}
