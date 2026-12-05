import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { OverviewSection } from "@/components/projects/overview-section";
import { TeamSection } from "@/components/projects/team-section";
import { Badge } from "@/components/ui/badge";
import { AuthorizationError, hasRole, type AuthenticatedUser } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { requireServerSession } from "@/modules/auth/session";
import { PROJECT_STATUS_LABELS } from "@/modules/projects/labels";
import { getProjectDetail, type ProjectDetail } from "@/modules/projects/queries";
import { MANAGER_ROLES } from "@/modules/projects/service";
import { PROJECT_TABS, projectTabSchema, type ProjectTab } from "@/modules/projects/validation";

const TAB_LABELS: Record<ProjectTab, string> = {
  overview: "Overview",
  milestones: "Milestones",
  kpis: "KPIs",
  team: "Team",
};

/** Outsiders get the same "not found" page as a missing project, so nothing is revealed. */
async function loadProject(user: AuthenticatedUser, id: string): Promise<ProjectDetail> {
  try {
    const project = await getProjectDetail(user, id);
    if (project) return project;
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
  }
  notFound();
}

function Section({ tab, project, canManage }: { tab: ProjectTab; project: ProjectDetail; canManage: boolean }) {
  switch (tab) {
    case "milestones":
      return <MilestonesSection project={project} canManage={canManage} />;
    case "kpis":
      return <KpisSection project={project} canManage={canManage} />;
    case "team":
      return <TeamSection project={project} />;
    default:
      return <OverviewSection project={project} />;
  }
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  const { id } = await params;
  const project = await loadProject(user, id);
  const tab = projectTabSchema.parse((await searchParams).tab);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <Link href="/projects" className="text-sm text-teal-800 hover:underline">
          Back to projects
        </Link>
        <div className="space-y-1">
          <p className="text-sm text-slate-500">{project.code}</p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold break-words">{project.name}</h1>
            <Badge variant="secondary">{PROJECT_STATUS_LABELS[project.status]}</Badge>
          </div>
          <p className="text-sm text-slate-600">{project.partners.join(", ")}</p>
        </div>

        <nav aria-label="Project sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
          {PROJECT_TABS.map((item) => (
            <Link
              key={item}
              href={`/projects/${project.id}?tab=${item}`}
              aria-current={item === tab ? "page" : undefined}
              className={cn(
                "border-b-2 px-3 py-2 text-sm font-medium",
                item === tab
                  ? "border-teal-700 text-teal-900"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              )}
            >
              {TAB_LABELS[item]}
            </Link>
          ))}
        </nav>

        <Section tab={tab} project={project} canManage={hasRole(user, MANAGER_ROLES)} />
      </main>
    </div>
  );
}
