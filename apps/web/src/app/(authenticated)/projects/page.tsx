import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderKanban, Plus, Upload } from "lucide-react";
import {
  MANAGER_ROLES,
  ROLES,
  hasRole,
  type DashboardSummary,
  type PageInfo,
  type ProjectListItem,
} from "@nirman/shared";
import { loadPortfolio } from "@/components/projects/portfolio-data";
import { ProjectPortfolio } from "@/components/projects/project-portfolio";
import { handleAccessError } from "@/lib/access";
import { Portfolio, type PortfolioRow } from "@/components/portfolio/portfolio";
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

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ details?: string }> }) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");
  const details = (await searchParams).details === "delivery";
  const [summary, projects] = await Promise.all([apiGet<DashboardSummary>("/api/dashboard/summary"), details ? Promise.resolve([]) : allProjects()]).catch(handleAccessError);
  const delivery = details ? await loadPortfolio(summary).catch(handleAccessError) : null;
  const health = new Map(summary.projects.map((row) => [row.id, row]));
  const canCreate = hasRole(user, MANAGER_ROLES);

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
        title="Projects"
        description={`${formatCount(delivery?.rows.length ?? rows.length)} ${(delivery?.rows.length ?? rows.length) === 1 ? "project" : "projects"} you can see. Status is worked out from milestones, targets and the latest approved update.`}
        actions={<>
          <Link href={details ? "/projects" : "/projects?details=delivery"} className={buttonVariants({ variant: "outline" })}>
            {details ? "Portfolio views" : "Delivery details"}
          </Link>
          {user.role === "partnership" && (
            <Link href="/projects/import" className={buttonVariants({ variant: "outline" })}>
              <Upload aria-hidden="true" /> Import workbook
            </Link>
          )}
          {newButton}
        </>}
      />
      {delivery ? <ProjectPortfolio rows={delivery.rows} dues={delivery.dues} /> : rows.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={canCreate ? "Create the first project to start tracking it." : "You are not on any project yet. Ask an admin to add you to one."}
          action={newButton}
        />
      ) : (
        <Portfolio rows={rows} today={summary.today} />
      )}
    </>
  );
}
