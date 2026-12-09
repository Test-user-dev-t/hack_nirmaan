import type { DashboardSummary, ProjectDetail, ProjectHealthRow, ProjectListItem, ProjectMoney, ReportDueRow } from "@nirman/shared";
import { apiGet } from "@/lib/api-server";

export interface PortfolioProject {
  id: string;
  code: string;
  name: string;
  status: ProjectListItem["status"];
  partners: string[];
  program: string | null;
  opsManager: string | null;
  startDate: string;
  endDate: string;
  milestoneCount: number;
  nextMilestoneDate: string | null;
  health: ProjectHealthRow | null;
  finances: Pick<ProjectMoney, "currency" | "received" | "spent"> | null;
}

export type PortfolioDue = ReportDueRow & { projectName: string };

export async function loadPortfolio(summary: DashboardSummary, { includeFinances = false } = {}) {
  const { projects } = await apiGet<{ projects: ProjectListItem[] }>("/api/projects");
  const healthById = new Map(summary.projects.map((project) => [project.id, project]));
  const rows: PortfolioProject[] = [];
  const dues: PortfolioDue[] = [];
  // Cap concurrent requests while the API serves these fields per project.
  for (let start = 0; start < projects.length; start += 8) {
    const batch = await Promise.all(projects.slice(start, start + 8).map(async (row) => {
      const path = `/api/projects/${encodeURIComponent(row.id)}`;
      const [{ project }, dates, money] = await Promise.all([
        apiGet<{ project: ProjectDetail }>(path),
        apiGet<{ dues: ReportDueRow[] }>(`${path}/reports/dues`),
        includeFinances && row.status === "ACTIVE" ? apiGet<ProjectMoney>(`${path}/money`) : null,
      ]);
      return {
        row: {
          ...row,
          program: project.programName,
          opsManager: project.members.filter((member) => member.role === "OPS_MANAGER").map((member) => member.name).join(", ") || null,
          startDate: project.startDate,
          endDate: project.endDate,
          milestoneCount: project.milestones.length,
          health: healthById.get(row.id) ?? null,
          finances: money ? { currency: money.currency, received: money.received, spent: money.spent } : null,
        },
        dates: dates.dues.map((due) => ({ ...due, projectName: row.name })),
      };
    }));
    for (const result of batch) {
      rows.push(result.row);
      dues.push(...result.dates);
    }
  }
  return { rows, dues: dues.sort((a, b) => a.dueOn.localeCompare(b.dueOn)) };
}
