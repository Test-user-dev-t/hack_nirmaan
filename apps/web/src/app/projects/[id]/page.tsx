import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MANAGER_ROLES,
  PROJECT_STATUS_LABELS,
  PROJECT_TABS,
  EXPENSE_ROLES,
  RECEIPT_ROLES,
  REPORT_ROLES,
  SUBMITTER_ROLES,
  hasRole,
  projectTabSchema,
  type ProjectDetail,
  type ProjectTab,
} from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { OverviewSection } from "@/components/projects/overview-section";
import { TeamSection } from "@/components/projects/team-section";
import { KpiProgressCard } from "@/components/dashboard/kpi-progress-card";
import { DiscussionSection } from "@/components/reviews/discussion-section";
import { FundsSection } from "@/components/money/funds-section";
import { ReportsSection } from "@/components/reports/reports-section";
import { ProgressSection } from "@/components/submissions/progress-section";
import { Badge } from "@/components/ui/badge";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const TAB_LABELS: Record<ProjectTab, string> = {
  overview: "Overview",
  milestones: "Milestones",
  kpis: "KPIs",
  progress: "Progress",
  funds: "Funds",
  reports: "Reports",
  team: "Team",
};

/** Outsiders get the same "not found" page as a missing project, so nothing is revealed. */
async function loadProject(id: string): Promise<ProjectDetail> {
  try {
    const path = `/api/projects/${encodeURIComponent(id)}`;
    return (await apiGet<{ project: ProjectDetail }>(path)).project;
  } catch (error) {
    if (error instanceof ApiRequestError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
}

interface SectionProps {
  tab: ProjectTab;
  project: ProjectDetail;
  canManage: boolean;
  canSubmit: boolean;
  canReport: boolean;
  canReceive: boolean;
  canSpend: boolean;
  corrects: string | undefined;
}

function Section({ tab, project, canManage, canSubmit, canReport, canReceive, canSpend, corrects }: SectionProps) {
  switch (tab) {
    case "milestones":
      return (
        <div className="space-y-4">
          <MilestonesSection project={project} canManage={canManage} />
          <DiscussionSection projectId={project.id} />
        </div>
      );
    case "kpis":
      return <KpisSection project={project} canManage={canManage} />;
    case "progress":
      return <ProgressSection projectId={project.id} canSubmit={canSubmit} corrects={corrects} />;
    case "funds":
      return <FundsSection projectId={project.id} canReceive={canReceive} canSpend={canSpend} />;
    case "reports":
      return <ReportsSection projectId={project.id} canGenerate={canReport} />;
    case "team":
      return <TeamSection project={project} />;
    default:
      return (
        <div className="space-y-4">
          <OverviewSection project={project} />
          <KpiProgressCard projectId={project.id} />
        </div>
      );
  }
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[]; corrects?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  const { id } = await params;
  const project = await loadProject(id);
  const query = await searchParams;
  const tab = projectTabSchema.parse(query.tab);
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;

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

        <Section
          tab={tab}
          project={project}
          canManage={hasRole(user, MANAGER_ROLES)}
          canSubmit={hasRole(user, SUBMITTER_ROLES)}
          canReport={hasRole(user, REPORT_ROLES)}
          canReceive={hasRole(user, RECEIPT_ROLES)}
          canSpend={hasRole(user, EXPENSE_ROLES)}
          corrects={corrects}
        />
      </main>
    </div>
  );
}
