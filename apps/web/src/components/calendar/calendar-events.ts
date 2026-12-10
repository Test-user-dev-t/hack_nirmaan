import {
  MILESTONE_STATUS_LABELS,
  formatDate,
  type InstalmentStatus,
  type MilestoneStatus,
  type ReportDueRow,
} from "@nirman/shared";

export type CalendarEventKind = "milestone" | "activity" | "report_due" | "instalment";

export interface CalendarEventItem {
  id: string;
  kind: CalendarEventKind;
  date: string;
  title: string;
  subtitle?: string;
  href: string;
  projectIds: string[];
  projectLabel: string;
  statusLabel?: string;
  tone?: "warning" | "danger" | "success" | "secondary";
}

type ProjectDate = { id: string; projectId: string; title: string; date: string };

export interface CalendarSchedule {
  today: string;
  projects: { id: string; code: string; name: string }[];
  milestones: (ProjectDate & { status: MilestoneStatus })[];
  activities: ProjectDate[];
  reportDues: ReportDueRow[];
  instalments: {
    id: string; grantId: string; grantTitle: string; label: string; date: string;
    projectIds: string[]; status: InstalmentStatus;
  }[];
}

const reportStatus = {
  met: "Issued", overdue: "Overdue", due_soon: "Due soon", upcoming: "Upcoming", cancelled: "Cancelled",
};
const instalmentStatus = {
  received: "Received", partly_received: "Partly received", overdue: "Overdue",
  upcoming: "Upcoming", cancelled: "Cancelled",
};

export function calendarEvents(schedule: CalendarSchedule): CalendarEventItem[] {
  const byId = new Map(schedule.projects.map(({ id, code, name }) => [id, `${code} · ${name}`]));
  const projectLabel = (ids: string[]) => ids.map((id) => byId.get(id)).filter(Boolean).join(", ");
  const projectEvent = (id: string, projectId: string, kind: CalendarEventKind, tab: string) => ({
    id: `${kind}-${id}`, kind, projectIds: [projectId], projectLabel: projectLabel([projectId]),
    href: `/projects/${projectId}?tab=${tab}`,
  });

  return [
    ...schedule.milestones.map(({ id, projectId, title, date, status }): CalendarEventItem => ({
      ...projectEvent(id, projectId, "milestone", "milestones"), title, date,
      statusLabel: MILESTONE_STATUS_LABELS[status],
      tone: status === "overdue" ? "danger" : status === "due_soon" ? "warning" : "secondary",
    })),
    ...schedule.activities.map(({ id, projectId, title, date }): CalendarEventItem => ({
      ...projectEvent(id, projectId, "activity", "milestones"), title, date,
    })),
    ...schedule.reportDues.map((row): CalendarEventItem => ({
      ...projectEvent(row.id, row.projectId, "report_due", "reports"),
      title: row.kindLabel, date: row.dueOn,
      subtitle: `Covers ${formatDate(row.periodStart)} to ${formatDate(row.periodEnd)}`,
      statusLabel: reportStatus[row.status],
      tone: row.status === "overdue" ? "danger" : row.status === "due_soon" ? "warning" : row.status === "met" ? "success" : "secondary",
    })),
    ...schedule.instalments.map((row): CalendarEventItem => ({
      id: `instalment-${row.id}`, kind: "instalment", title: row.label, date: row.date,
      subtitle: row.grantTitle, projectIds: row.projectIds, projectLabel: projectLabel(row.projectIds),
      href: `/grants/${row.grantId}`,
      statusLabel: instalmentStatus[row.status],
      tone: row.status === "overdue" ? "danger" : row.status === "received" ? "success" : "secondary",
    })),
  ];
}

export function filterCalendarEvents(events: readonly CalendarEventItem[], kind: string, project: string) {
  return events
    .filter((event) => (kind === "all" || event.kind === kind) && (project === "all" || event.projectIds.includes(project)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
