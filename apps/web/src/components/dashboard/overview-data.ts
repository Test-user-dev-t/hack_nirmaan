import type { DashboardSummary, ProjectDetail, ProjectListItem, ProjectMoney, SubmissionListItem } from "@nirman/shared";
import { dayOffset } from "@/components/charts/activity-data";
import { apiGet } from "@/lib/api-server";
import type { CalendarItem } from "@/lib/api-types/calendar";
import type { DashboardProject } from "./overview-model";

export async function loadPartnershipOverview(summary: DashboardSummary) {
  const { projects } = await apiGet<{ projects: ProjectListItem[] }>("/api/projects");
  if (!projects.length) return { rows: [], items: [] };

  const health = new Map(summary.projects.map((project) => [project.id, project]));
  const rows: DashboardProject[] = [];
  const today = summary.today;
  let from = dayOffset(today, -30);
  let to = dayOffset(today, 30);

  for (let start = 0; start < projects.length; start += 8) {
    const batch = await Promise.all(projects.slice(start, start + 8).map(async (row) => {
      const path = `/api/projects/${encodeURIComponent(row.id)}`;
      const active = row.status === "ACTIVE";
      const [{ project }, money, { submissions }] = await Promise.all([
        apiGet<{ project: ProjectDetail }>(path),
        active ? apiGet<ProjectMoney>(`${path}/money`) : null,
        apiGet<{ submissions: SubmissionListItem[] }>(`${path}/submissions`),
      ]);
      for (const milestone of project.milestones) {
        if (milestone.targetDate < from) from = milestone.targetDate;
        if (milestone.targetDate > to) to = milestone.targetDate;
      }
      return {
        id: row.id,
        name: row.name,
        status: row.status,
        partners: row.partners,
        program: project.programName,
        health: health.get(row.id) ?? null,
        milestoneCount: project.milestones.length,
        money: money && (money.grants.length || Number(money.spent) !== 0 || Number(money.received) !== 0) ? {
          currency: money.currency,
          grants: money.grants.map(({ allocated, received, fundOrigin }) => ({ allocated, received, fundOrigin })),
          spent: money.spent,
        } : null,
        submissions: submissions.map(({ state, submittedAt, supersededById }) => ({ state, submittedAt, supersededById })),
      };
    }));
    rows.push(...batch);
  }

  const { items } = await apiGet<{ items: CalendarItem[] }>(`/api/calendar?from=${from}&to=${to}`);
  return { rows, items };
}
