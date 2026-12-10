import Link from "next/link";
import { BarChart3, Building2, CalendarRange, FileText, Flag, LayoutGrid, Users, Wallet, type LucideIcon } from "lucide-react";
import {
  EXPENSE_CHECK_ROLES,
  EXPENSE_ROLES,
  FIELD_SETUP_ROLES,
  MANAGER_ROLES,
  PROJECT_STATUS_LABELS,
  RECEIPT_ROLES,
  REPORT_ROLES,
  SUBMITTER_ROLES,
  formatDate,
  hasRole,
  projectTabSchema,
  type ProjectDetail,
} from "@nirman/shared";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { OverviewSection } from "@/components/projects/overview-section";
import type { ProjectWork } from "@/components/ops/work-types";
import { ProjectChanges } from "@/components/projects/project-changes";
import { ProjectGlance } from "@/components/projects/project-glance";
import { TeamSection } from "@/components/projects/team-section";
import { KpiProgressCard } from "@/components/dashboard/kpi-progress-card";
import { DiscussionSection } from "@/components/reviews/discussion-section";
import { FundsSection } from "@/components/money/funds-section";
import { ReportsSection } from "@/components/reports/reports-section";
import { ProgressSection } from "@/components/submissions/progress-section";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const SECTIONS = ["overview", "plan", "progress", "funds", "reports", "team"] as const;
type SectionName = typeof SECTIONS[number];

const SECTIONS_META: Record<SectionName, { label: string; icon: LucideIcon }> = {
  overview: { label: "Overview", icon: LayoutGrid },
  plan: { label: "Plan", icon: Flag },
  progress: { label: "Progress", icon: BarChart3 },
  funds: { label: "Funds", icon: Wallet },
  reports: { label: "Reports", icon: FileText },
  team: { label: "Team", icon: Users },
};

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
  tab: SectionName;
  work: ProjectWork;
  legacyKpis: boolean;
  userId: string;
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
  cursor: string | undefined;
  fromReport: string | undefined;
}

function Section({
  tab,
  work,
  legacyKpis,
  userId,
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
  cursor,
  fromReport,
}: SectionProps) {
  switch (tab) {
    case "plan":
      return (
        <div className="space-y-6">
          {legacyKpis ? <KpisSection project={project} canManage={canManage} /> : null}
          <MilestonesSection
            project={project}
            completedMilestones={work.completedMilestones}
            canManage={canManage}
            canSetup={canSetup}
            canSubmit={canSubmit}
            discussion={<DiscussionSection projectId={project.id} />}
          />
          {!legacyKpis ? <KpisSection project={project} canManage={canManage} /> : null}
        </div>
      );
    case "progress":
      return <ProgressSection projectId={project.id} canSubmit={canSubmit} corrects={corrects} cursor={cursor} userId={userId} />;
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
          <ProjectChanges work={work} />
          <KpiProgressCard projectId={project.id} />
          <OverviewSection project={project} overdue={work.overdueMilestones.length} />
        </div>
      );
  }
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[]; corrects?: string | string[]; from?: string | string[]; cursor?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  const { id } = await params;
  const project = await loadProject(id);
  const query = await searchParams;
  const legacy = projectTabSchema.parse(query.tab);
  const tab = query.tab === "plan" || legacy === "milestones" || legacy === "kpis" ? "plan" : legacy;
  const work = await apiGet<ProjectWork>(`/api/ops/projects/${encodeURIComponent(project.id)}`).catch(handleAccessError);
  const canSubmit = hasRole(user, SUBMITTER_ROLES);
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;
  const fromReport = typeof query.from === "string" ? query.from : undefined;

  return (
    <>
        <PageHeader
          crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code }]}
          title={<span className="break-words">{project.name}</span>}
          meta={<ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />}
          actions={canSubmit && tab === "overview" ? (
            <Link href={`/projects/${project.id}?tab=progress#submit`} className={buttonVariants()}>Record progress</Link>
          ) : undefined}
          description={
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4 text-slate-600" aria-hidden="true" />{project.partners.join(", ") || "No partner"}</span>
              <span className="inline-flex items-center gap-1.5"><CalendarRange className="h-4 w-4 text-slate-600" aria-hidden="true" />{formatDate(project.startDate)} to {formatDate(project.endDate)}</span>
              <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-slate-600" aria-hidden="true" />{project.members.length} team members</span>
            </span>
          }
        />

        <ProjectGlance work={work} />

        <nav aria-label="Project sections" className="sm:border-b sm:border-slate-200">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1.5 sm:flex sm:flex-wrap sm:gap-x-6 sm:rounded-none sm:bg-transparent sm:p-0">
            {SECTIONS.map((item) => {
              const { label, icon: Icon } = SECTIONS_META[item];
              const active = item === tab;
              return (
                <Link
                  key={item}
                  href={`/projects/${project.id}?tab=${item}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium transition-colors",
                    "sm:-mb-px sm:min-h-0 sm:flex-row sm:gap-2 sm:rounded-none sm:border-b-2 sm:px-1 sm:py-3 sm:text-sm",
                    active
                      ? "bg-white text-indigo-700 shadow-sm sm:border-indigo-600 sm:bg-transparent sm:shadow-none"
                      : "text-slate-600 hover:text-slate-900 sm:border-transparent sm:text-slate-600 sm:hover:border-slate-300 sm:hover:text-slate-800"
                  )}
                >
                  <Icon className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>

        <Section
          tab={tab}
          work={work}
          userId={user.id}
          legacyKpis={legacy === "kpis"}
          project={project}
          canManage={hasRole(user, MANAGER_ROLES)}
          canSetup={hasRole(user, FIELD_SETUP_ROLES)}
          canSubmit={canSubmit}
          canReport={hasRole(user, REPORT_ROLES)}
          canReceive={hasRole(user, RECEIPT_ROLES)}
          canSpend={hasRole(user, EXPENSE_ROLES)}
          canCheckExpense={hasRole(user, EXPENSE_CHECK_ROLES)}
          isAdmin={user.role === "admin"}
          isOps={user.role === "ops"}
          corrects={corrects}
          cursor={typeof query.cursor === "string" ? query.cursor : undefined}
          fromReport={fromReport}
        />
    </>
  );
}
