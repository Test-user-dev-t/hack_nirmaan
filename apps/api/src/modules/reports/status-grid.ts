import type { Prisma } from "@prisma/client";
import {
  REPORT_GRID_COLUMNS,
  reportStatusGridQuerySchema,
  type ReportDueRow,
  type ReportGridCell,
  type ReportGridColumn,
  type ReportStatusGrid,
  type ReportingFrequency,
  ROLES,
} from "@nirman/shared";
import { prisma } from "@/lib/db";
import { assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";
import { scheduledReportPeriods } from "./cadence";
import { toReportDueRows } from "./dues";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const quarters = ["Q1", "Q2", "Q3", "Q4"] as const;

function cellColumn(frequency: ReportingFrequency, periodEnd: Date): ReportGridColumn {
  if (frequency === "YEARLY") return "Annual";
  const month = periodEnd.getUTCMonth();
  if (frequency === "MONTHLY") return months[month]!;
  return quarters[Math.floor(((month + 9) % 12) / 3)]!;
}

const severity = { NOT_APPLICABLE: 0, SENT: 1, DUE: 2, OVERDUE: 3 } as const;

export function reportGridCells(dues: readonly { due: ReportDueRow; column: ReportGridColumn }[]) {
  const cells = Object.fromEntries(REPORT_GRID_COLUMNS.map((column) => [column, { status: "NOT_APPLICABLE" }])) as Record<ReportGridColumn, ReportGridCell>;
  for (const { due, column } of dues) {
    if (due.status === "cancelled") continue;
    const cell: ReportGridCell = due.metBy
      ? { status: "SENT", sentOn: due.metBy.issuedAt.slice(0, 10) }
      : { status: due.status === "overdue" ? "OVERDUE" : "DUE", dueOn: due.dueOn };
    const current = cells[column];
    if (severity[cell.status] > severity[current.status] ||
      ("dueOn" in cell && "dueOn" in current && cell.status === current.status && cell.dueOn < current.dueOn) ||
      ("sentOn" in cell && "sentOn" in current && cell.sentOn > current.sentOn)) {
      cells[column] = cell;
    }
  }
  return cells;
}

const cadenceSelect = { select: { frequency: true, dayOfPeriod: true } } as const;

function dueFrequency(
  due: { reportKind: { key: string }; periodStart: Date; periodEnd: Date },
  cadence: { frequency: ReportingFrequency; dayOfPeriod: number } | null | undefined,
  start: Date,
  end: Date,
): ReportingFrequency {
  if (due.reportKind.key === "ANNUAL") return "YEARLY";
  // An automatic obligation can cover only part of a cadence period at a project or grant boundary.
  if (cadence && scheduledReportPeriods(cadence, start, end).some(
    (period) => +period.periodStart === +due.periodStart && +period.periodEnd === +due.periodEnd,
  )) return cadence.frequency;

  const monthsSpanned = (due.periodEnd.getUTCFullYear() - due.periodStart.getUTCFullYear()) * 12
    + due.periodEnd.getUTCMonth() - due.periodStart.getUTCMonth() + 1;
  if (monthsSpanned > 3) return "YEARLY";
  return monthsSpanned > 1 ? "QUARTERLY" : "MONTHLY";
}

function distinctOptions(options: { id: string; name: string }[]) {
  return [...new Map(options.map((option) => [option.id, option])).values()]
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export async function loadReportStatusGrid(
  user: AuthenticatedUser,
  rawQuery: unknown,
  asOf = today(),
): Promise<{ grid: ReportStatusGrid; format: "json" | "xlsx" }> {
  assertHasRole(user, ROLES);
  const scope = staffProjectFilter(user);
  const { fy, vertical, partnershipManagerId, format = "json" } = reportStatusGridQuerySchema.parse(rawQuery);
  const year = Number(fy.slice(0, 4));
  const start = new Date(Date.UTC(year, 3, 1));
  const end = new Date(Date.UTC(year + 1, 3, 1));
  const dueScope = { cancelledAt: null, periodEnd: { gte: start, lt: end } } satisfies Prisma.ReportDueWhereInput;

  const projects = await prisma.project.findMany({
    where: {
      ...scope,
      OR: [{ startDate: { lt: end }, endDate: { gte: start } }, { reportDues: { some: dueScope } }],
    },
    orderBy: [{ programTemplate: { name: "asc" } }, { name: "asc" }, { code: "asc" }],
    select: {
      id: true, code: true, name: true, startDate: true, endDate: true,
      programTemplate: { select: { id: true, name: true } },
      reportCadence: cadenceSelect,
      funding: { select: { grant: { select: { partner: { select: { name: true } } } } } },
      sites: { where: { archivedAt: null }, select: { district: true, state: true } },
      members: {
        where: { role: "PARTNERSHIP_MANAGER", user: { role: "partnership", disabledAt: null } },
        select: { user: { select: { id: true, name: true } } },
      },
      reportDues: {
        where: dueScope,
        include: {
          reportKind: { select: { key: true, label: true } },
          grant: { select: { startDate: true, endDate: true, reportCadence: cadenceSelect } },
        },
      },
    },
  });

  const selected = projects.filter((project) => (
    (!vertical || project.programTemplate?.id === vertical ||
      project.programTemplate?.name.toLowerCase() === vertical.toLowerCase()) &&
    (!partnershipManagerId || project.members.some(({ user: manager }) => manager.id === partnershipManagerId))
  ));
  const resolved = new Map((await toReportDueRows(selected.flatMap((project) => project.reportDues), asOf))
    .map((due) => [due.id, due]));
  const rows = selected.map((project) => ({
    projectId: project.id,
    code: project.code,
    projectName: project.name,
    vertical: project.programTemplate,
    partners: [...new Set(project.funding.map(({ grant }) => grant.partner.name))].sort(),
    locations: [...new Set(project.sites.map(({ district, state }) => [district, state].filter(Boolean).join(", ")).filter(Boolean))].sort(),
    partnershipManagers: distinctOptions(project.members.map(({ user: manager }) => manager)),
    cells: reportGridCells(project.reportDues.map((due) => {
      const grant = due.grant;
      const periodStart = grant && grant.startDate > project.startDate ? grant.startDate : project.startDate;
      const periodEnd = grant?.endDate && grant.endDate < project.endDate ? grant.endDate : project.endDate;
      const cadence = grant ? grant.reportCadence : project.reportCadence;
      return { due: resolved.get(due.id)!, column: cellColumn(dueFrequency(due, cadence, periodStart, periodEnd), due.periodEnd) };
    })),
  }));

  return {
    format,
    grid: {
      fy,
      rows,
      verticals: distinctOptions(projects.flatMap(({ programTemplate }) => programTemplate ? [programTemplate] : [])),
      partnershipManagers: distinctOptions(projects.flatMap(({ members }) => members.map(({ user: manager }) => manager))),
    },
  };
}
