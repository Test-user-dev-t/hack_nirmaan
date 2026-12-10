import Link from "next/link";
import { BarChart3, Building2, CalendarRange, FileText, Flag, LayoutGrid, Target, Users, Wallet, type LucideIcon } from "lucide-react";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_TABS,
  formatDate,
  projectTabSchema,
  type ProjectDetail,
  type ProjectTab,
} from "@nirman/shared";
import { canManageInUi, canReceiveInUi, canReportInUi, canSpendInUi, canSubmitInUi, isOversightAdmin } from "@/lib/ui-permissions";
import { Badge } from "@/components/ui/badge";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { AdminProjectSummary } from "@/components/projects/admin-project-summary";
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

/** Admin oversees: targets, milestones and team fold into the overview, leaving the record tabs. */
const ADMIN_TABS: readonly ProjectTab[] = ["overview", "progress", "funds", "reports"];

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
  readOnly: boolean;
  canManage: boolean;
  canSubmit: boolean;
  canReport: boolean;
  canReceive: boolean;
  canSpend: boolean;
  corrects: string | undefined;
}

function Section({ tab, project, readOnly, canManage, canSubmit, canReport, canReceive, canSpend, corrects }: SectionProps) {
  switch (tab) {
    case "milestones":
      return (
        <MilestonesSection project={project} canManage={canManage} discussion={<DiscussionSection projectId={project.id} readOnly={readOnly} />} />
      );
    case "kpis":
      return <KpisSection project={project} canManage={canManage} />;
    case "progress":
      return <ProgressSection projectId={project.id} canSubmit={canSubmit} corrects={corrects} showDeliveryOverview={readOnly} />;
    case "funds":
      return <FundsSection projectId={project.id} canReceive={canReceive} canSpend={canSpend} />;
    case "reports":
      return <ReportsSection projectId={project.id} canGenerate={canReport} />;
    case "team":
      return <TeamSection project={project} />;
    default:
      if (readOnly) return <AdminProjectSummary project={project} />;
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
  searchParams: Promise<{ tab?: string | string[]; corrects?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  const { id } = await params;
  const project = await loadProject(id);
  const query = await searchParams;
  const requestedTab = projectTabSchema.parse(query.tab);
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;

  const readOnly = isOversightAdmin(user);
  const tabs = readOnly ? ADMIN_TABS : PROJECT_TABS;
  const tab = tabs.includes(requestedTab) ? requestedTab : "overview";

  return (
    <>
        <PageHeader
          crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code }]}
          title={<span className="break-words">{project.name}</span>}
          meta={
            <>
              <ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
              {readOnly ? <Badge variant="secondary">Oversight view · Read-only</Badge> : null}
            </>
          }
          description={
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4 text-ink-3" aria-hidden="true" />{project.partners.join(", ") || "No partner"}</span>
              <span className="inline-flex items-center gap-1.5"><CalendarRange className="h-4 w-4 text-ink-3" aria-hidden="true" />{formatDate(project.startDate)} to {formatDate(project.endDate)}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-ink-3" aria-hidden="true" />{project.members.length} team members</span>
            </span>
          }
        />

        <nav aria-label="Project sections" className="sm:border-b sm:border-line">
          <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-surface-2 p-1.5 sm:flex sm:gap-6 sm:rounded-none sm:bg-transparent sm:p-0">
            {tabs.map((item) => {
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
                      ? "bg-surface text-brand-ink shadow-xs sm:border-brand sm:bg-transparent sm:shadow-none"
                      : "text-ink-2 hover:text-ink sm:border-transparent sm:text-ink-3 sm:hover:border-line-strong sm:hover:text-ink"
                  )}
                >
                  <Icon className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                  {TAB_LABELS[item]}
                  {count === null ? null : (
                    <span className={cn("hidden rounded-full px-1.5 text-xs tabular-nums sm:inline", active ? "bg-brand-soft text-brand-ink" : "bg-surface-2 text-ink-3")}>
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
          readOnly={readOnly}
          canManage={canManageInUi(user)}
          canSubmit={canSubmitInUi(user)}
          canReport={canReportInUi(user)}
          canReceive={canReceiveInUi(user)}
          canSpend={canSpendInUi(user)}
          corrects={corrects}
        />
    </>
  );
}
