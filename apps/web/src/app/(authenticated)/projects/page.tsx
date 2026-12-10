import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import {
  type DashboardSummary,
  type PageInfo,
  type ProjectListItem,
} from "@nirman/shared";
import { canManageInUi, isOversightAdmin } from "@/lib/ui-permissions";
import { AdminProjectsDirectory } from "@/components/portfolio/admin-projects-directory";
import { Portfolio, type PortfolioRow } from "@/components/portfolio/portfolio";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatCount } from "@/lib/format";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Projects" };

/** Every project the user can see, a page of 100 at a time from the API. */
async function allProjects(): Promise<ProjectListItem[]> {
  const rows: ProjectListItem[] = [];
  let cursor: string | null = null;
  for (let guard = 0; guard < 20; guard += 1) {
    const query: string = cursor ? `?limit=100&cursor=${encodeURIComponent(cursor)}` : "?limit=100";
    const result: { projects: ProjectListItem[]; page?: PageInfo } = await apiGet(`/api/projects${query}`);
    rows.push(...result.projects);
    cursor = result.page?.nextCursor ?? null;
    if (!cursor) break;
  }
  return rows;
}

export default async function ProjectsPage() {
  const { user } = await requireServerSession();
  const [summary, projects] = await Promise.all([apiGet<DashboardSummary>("/api/dashboard/summary"), allProjects()]);
  const health = new Map(summary.projects.map((row) => [row.id, row]));
  const canCreate = canManageInUi(user);
  const oversightOnly = isOversightAdmin(user);

  const rows: PortfolioRow[] = projects.map((project) => {
    const row = health.get(project.id);
    const kpi = row?.kpis.find((k) => k.percentOfTarget !== null) ?? null;
    return {
      id: project.id,
      code: project.code,
      name: project.name,
      partners: project.partners,
      state: project.status,
      nextMilestoneDate: project.nextMilestoneDate,
      health: row?.status ?? "on_track",
      reason: row?.reasons[0] ?? null,
      latestSubmissionAt: row?.latestSubmissionAt ?? null,
      mainTarget: kpi ? { name: kpi.name, percent: kpi.percentOfTarget ?? 0 } : null,
      program: row?.program ?? null,
      managers: row?.managers ?? [],
    };
  });

  const newButton = canCreate ? (
    <Link href="/projects/new" className={buttonVariants()}>
      <Plus aria-hidden="true" />
      New project
    </Link>
  ) : null;

  return (
    <>
      <PageHeader
        eyebrow={oversightOnly ? "PORTFOLIO OVERSIGHT" : "PROJECT DELIVERY"}
        title="Projects"
        description={
          oversightOnly
            ? `${formatCount(rows.length)} ${rows.length === 1 ? "project" : "projects"} tracked across Nirmaan (read-only oversight).`
            : `${formatCount(rows.length)} ${rows.length === 1 ? "project" : "projects"} you can see. Status is worked out from milestones, targets and the latest approved update.`
        }
        meta={oversightOnly ? <Badge variant="secondary">Oversight view · Read-only</Badge> : undefined}
        actions={newButton}
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={canCreate ? "Create the first project to start tracking it." : "You are not on any project yet. Ask an admin to add you to one."}
          action={newButton}
        />
      ) : oversightOnly ? (
        <AdminProjectsDirectory rows={rows} today={summary.today} />
      ) : (
        <Portfolio rows={rows} today={summary.today} />
      )}
    </>
  );
}
