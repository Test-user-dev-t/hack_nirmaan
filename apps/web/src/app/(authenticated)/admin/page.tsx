import type { DashboardSummary, FunderPortfolio, ProgramRollup, ProgramTemplateSummary, ProjectListItem } from "@nirman/shared";
import { LeadershipOverview } from "@/components/admin/leadership-overview";
import { getAdminData } from "./admin-api";

export default async function AdminPage() {
  const [dashboard, { projects }, portfolio, { templates }] = await Promise.all([
    getAdminData<DashboardSummary>("/api/dashboard/summary"),
    getAdminData<{ projects: ProjectListItem[] }>("/api/projects"),
    getAdminData<FunderPortfolio>("/api/partners/portfolio"),
    getAdminData<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true"),
  ]);
  const programs = await Promise.all(
    templates
      .filter((template) => template.projectCount > 0)
      .map((template) => getAdminData<ProgramRollup>(`/api/programs/${encodeURIComponent(template.id)}/rollup`)),
  );

  return <LeadershipOverview dashboard={dashboard} projects={projects} portfolio={portfolio} programs={programs} />;
}
