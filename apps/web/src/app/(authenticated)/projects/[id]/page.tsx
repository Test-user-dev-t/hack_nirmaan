import Link from "next/link";
import { BarChart3, Building2, CalendarRange, FileText, Flag, LayoutGrid, Target, Users, Wallet, type LucideIcon } from "lucide-react";
import {
  EXPENSE_CHECK_ROLES,
  EXPENSE_ROLES,
  FIELD_SETUP_ROLES,
  MANAGER_ROLES,
  PROJECT_STATUS_LABELS,
  PROJECT_TABS,
  RECEIPT_ROLES,
  REPORT_ROLES,
  SUBMITTER_ROLES,
  formatDate,
  hasRole,
  projectTabSchema,
  type ProjectDetail,
  type ProjectTab,
} from "@nirman/shared";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { OverviewSection } from "@/components/projects/overview-section";
import { ProjectGlance } from "@/components/projects/project-glance";
import { TeamSection } from "@/components/projects/team-section";
import { KpiProgressCard } from "@/components/dashboard/kpi-progress-card";
import { DiscussionSection } from "@/components/reviews/discussion-section";
import { FundsSection } from "@/components/money/funds-section";
import { ReportsSection } from "@/components/reports/reports-section";
import { ProgressSection } from "@/components/submissions/progress-section";
import { PageHeader } from "@/components/ui/page-header";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { handleAccessError } from "@/lib/access";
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

const TAB_ICONS: Record<ProjectTab, LucideIcon> = {
  overview: LayoutGrid,
  milestones: Flag,
  kpis: Target,
  progress: BarChart3,
  funds: Wallet,
  reports: FileText,
  team: Users,
};

function tabCount(tab: ProjectTab, project: ProjectDetail): number | null {
  if (tab === "milestones") return project.milestones.length;
  if (tab === "kpis") return project.kpis.length;
  if (tab === "team") return project.members.length;
  return null;
}

/** Outsiders get the same "not found" page as a missing project, so nothing is revealed. */
async function loadProject(id: string): Promise<ProjectDetail> {
  try {
    const path = `/api/projects/${encodeURIComponent(id)}`;
    return (await apiGet<{ project: ProjectDetail }>(path)).project;
  } catch (error) {
    handleAccessError(error);
  }
}

interface SectionProps {
  tab: ProjectTab;
  project: ProjectDetail;
  canManage: boolean;
  canSetup: boolean;
  canSubmit: boolean;
  canReport: boolean;
  canReceive: boolean;
  canSpend: boolean;
  canCheckExpense: boolean;
  isAdmin: boolean;
  isOps: boolean;
  corrects: string | undefined;
  fromReport: string | undefined;
}

function Section({
  tab,
  project,
  canManage,
  canSetup,
  canSubmit,
  canReport,
  canReceive,
  canSpend,
  canCheckExpense,
  isAdmin,
  isOps,
  corrects,
  fromReport,
}: SectionProps) {
  switch (tab) {
    case "milestones":
      return (
        <MilestonesSection
          project={project}
          canManage={canManage}
          canSetup={canSetup}
          discussion={<DiscussionSection projectId={project.id} />}
        />
      );
    case "kpis":
      return <KpisSection project={project} canManage={canManage} />;
    case "progress":
      return <ProgressSection projectId={project.id} canSubmit={canSubmit} corrects={corrects} />;
    case "funds":
      return <FundsSection projectId={project.id} canReceive={canReceive} canSpend={canSpend} canCheckExpense={canCheckExpense} />;
    case "reports":
      return <ReportsSection projectId={project.id} canGenerate={canReport} fromReport={fromReport} />;
    case "team":
      return (
        <TeamSection
          project={project}
          canEditMembers={canSetup}
          isManager={canManage}
          isAdmin={isAdmin}
          isOps={isOps}
        />
      );
    default:
      return (
        <div className="space-y-4">
          <ProjectGlance project={project} />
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
  searchParams: Promise<{ tab?: string | string[]; corrects?: string | string[]; from?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  const { id } = await params;
  const project = await loadProject(id);
  const query = await searchParams;
  const tab = projectTabSchema.parse(query.tab);
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;
  const fromReport = typeof query.from === "string" ? query.from : undefined;

  return (
    <>
        <PageHeader
          crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code }]}
          title={<span className="break-words">{project.name}</span>}
          meta={<ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />}
          description={
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />{project.partners.join(", ") || "No partner"}</span>
              <span className="inline-flex items-center gap-1.5"><CalendarRange className="h-4 w-4 text-slate-400" aria-hidden="true" />{formatDate(project.startDate)} to {formatDate(project.endDate)}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-slate-400" aria-hidden="true" />{project.members.length} team members</span>
            </span>
          }
        />

        <nav aria-label="Project sections" className="sm:border-b sm:border-slate-200">
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-100 p-1.5 sm:flex sm:gap-6 sm:rounded-none sm:bg-transparent sm:p-0">
            {PROJECT_TABS.map((item) => {
              const Icon = TAB_ICONS[item];
              const count = tabCount(item, project);
              const active = item === tab;
              return (
                <Link
                  key={item}
                  href={`/projects/${project.id}?tab=${item}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors",
                    "sm:-mb-px sm:min-h-0 sm:flex-row sm:gap-2 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3 sm:text-sm",
                    active
                      ? "bg-white text-indigo-700 shadow-sm sm:border-indigo-600 sm:bg-transparent sm:shadow-none"
                      : "text-slate-600 hover:text-slate-900 sm:border-transparent sm:text-slate-500 sm:hover:border-slate-300 sm:hover:text-slate-800"
                  )}
                >
                  <Icon className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                  {TAB_LABELS[item]}
                  {count === null ? null : (
                    <span className={cn("hidden rounded-full px-1.5 text-xs tabular-nums sm:inline", active ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600")}>
                      {count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>

        <Section
          tab={tab}
          project={project}
          canManage={hasRole(user, MANAGER_ROLES)}
          canSetup={hasRole(user, FIELD_SETUP_ROLES)}
          canSubmit={hasRole(user, SUBMITTER_ROLES)}
          canReport={hasRole(user, REPORT_ROLES)}
          canReceive={hasRole(user, RECEIPT_ROLES)}
          canSpend={hasRole(user, EXPENSE_ROLES)}
          canCheckExpense={hasRole(user, EXPENSE_CHECK_ROLES)}
          isAdmin={user.role === "admin"}
          isOps={user.role === "ops"}
          corrects={corrects}
          fromReport={fromReport}
        />
    </>
  );
}
