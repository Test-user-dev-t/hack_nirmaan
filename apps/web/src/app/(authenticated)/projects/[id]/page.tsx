import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BarChart3, Building2, CalendarRange, FileClock, FilePenLine, FileText, Flag, Image, LayoutGrid, MapPin, MessagesSquare, Target, Users, Wallet } from "lucide-react";
import {
  EXPENSE_ROLES, FIELD_SETUP_ROLES, MANAGER_ROLES, PARTNERSHIP_VIEW_ROLES, PROJECT_STATUS_LABELS, RECEIPT_ROLES, ROLES, SUBMITTER_ROLES,
  formatDate, hasRole, pageQuerySchema,
  type ActivityRow, type AuthenticatedUser, type CommentsResponse, type KpiProgress, type ProjectDetail,
  type ProjectMemberDto, type ProjectMoney, type ReportDueRow, type ReportListItem, type SiteRow, type SubmissionListItem,
} from "@nirman/shared";
import { KpiProgressCard } from "@/components/dashboard/kpi-progress-card";
import { FundsSection } from "@/components/money/funds-section";
import { PageLoading } from "@/components/page-loading";
import { BudgetSection } from "@/components/projects/budget-section";
import { ConversationSection } from "@/components/projects/conversation-section";
import { EscalateProject } from "@/components/projects/escalate-project";
import { CommitmentsSection } from "@/components/projects/commitments-section";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { ProjectEvidence, ProjectEvidencePreview, ProjectHistory, ProjectReportSchedule } from "@/components/projects/project-records";
import { ProjectSectionLink } from "@/components/projects/project-section-link";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { ProjectWorkspaceOverview } from "@/components/projects/project-workspace-overview";
import { TeamSection } from "@/components/projects/team-section";
import { ProjectGlance } from "@/components/projects/project-glance";
import { LinkPendingIndicator } from "@/components/layout/link-pending-indicator";
import { ReportsSection } from "@/components/reports/reports-section";
import { ProgressSection } from "@/components/submissions/progress-section";
import { buttonVariants } from "@/components/ui/button";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", Icon: LayoutGrid, label: "Overview" },
  { key: "commitments", Icon: FilePenLine, label: "Commitments" },
  { key: "milestones", Icon: Flag, label: "Milestones & activities" },
  { key: "kpis", Icon: Target, label: "Indicators" },
  { key: "progress", Icon: BarChart3, label: "Progress" },
  { key: "evidence", Icon: Image, label: "Evidence" },
  { key: "funds", Icon: Wallet, label: "Finance" },
  { key: "budget", Icon: Wallet, label: "Budget" },
  { key: "line-items", Icon: CalendarRange, label: "Line items" },
  { key: "conversation", Icon: MessagesSquare, label: "Conversation" },
  { key: "reports", Icon: FileText, label: "Reports" },
  { key: "history", Icon: FileClock, label: "History" },
  { key: "team", Icon: Users, label: "Team" },
] as const;

type WorkspaceTab = (typeof TABS)[number]["key"];

function projectTab(tab: string | string[] | undefined): WorkspaceTab {
  if (tab === "indicators") return "kpis";
  if (tab === "finance") return "funds";
  return TABS.find((item) => item.key === tab)?.key ?? "overview";
}

function projectData(id: string) {
  const base = `/api/projects/${encodeURIComponent(id)}`;
  return {
    activities: () => apiGet<{ activities: ActivityRow[] }>(`${base}/activities`),
    comments: () => apiGet<CommentsResponse>(`${base}/comments`),
    dues: () => apiGet<{ dues: ReportDueRow[] }>(`${base}/reports/dues`),
    finances: () => apiGet<ProjectMoney>(`${base}/money`),
    kpis: () => apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(id)}/kpis`),
    members: () => apiGet<{ members: ProjectMemberDto[] }>(`${base}/members`),
    reports: () => apiGet<{ reports: ReportListItem[] }>(`${base}/reports`),
    submissions: () => apiGet<{ submissions: SubmissionListItem[] }>(`${base}/submissions`),
  };
}

async function Section({ tab, project, user, corrects, interactionType, cursor, reportCursor }: {
  tab: WorkspaceTab;
  project: ProjectDetail;
  user: AuthenticatedUser;
  corrects: string | undefined;
  interactionType: unknown;
  cursor: unknown;
  reportCursor: string | undefined;
}) {
  const canManage = hasRole(user, MANAGER_ROLES);
  const projectId = project.id;
  const data = projectData(projectId);
  switch (tab) {
    case "commitments":
      return <CommitmentsSection project={project} canManage={canManage} />;
    case "milestones": {
      const canPlan = hasRole(user, FIELD_SETUP_ROLES);
      const [{ activities }, discussion, { members }] = await Promise.all([
        data.activities(),
        data.comments(),
        canPlan ? data.members() : { members: [] },
      ]).catch(handleAccessError);
      const owners = members
        .filter(({ disabledAt, siteId, projectRole }) => !disabledAt && !siteId && projectRole !== "VIEWER")
        .map(({ userId, name }) => ({ id: userId, name }));
      return <MilestonesSection key={projectId} project={project} canManage={canManage} canPlan={canPlan} activities={activities} discussion={discussion} owners={owners} />;
    }
    case "kpis":
      return (
        <div className="space-y-4">
          <KpiProgressCard projectId={projectId} />
          <KpisSection project={project} canManage={canManage} />
        </div>
      );
    case "progress":
      return <ProgressSection projectId={projectId} canSubmit={hasRole(user, SUBMITTER_ROLES)} corrects={corrects} />;
    case "evidence": {
      const { submissions } = await data.submissions().catch(handleAccessError);
      const latest = submissions.find((row) => row.state === "approved" && row.photoCount > 0);
      return (
        <div className="space-y-4">
          {latest ? <ProjectEvidencePreview projectId={projectId} submissionId={latest.id} /> : null}
          <ProjectEvidence projectId={projectId} submissions={submissions} />
        </div>
      );
    }
    case "funds":
      return <FundsSection projectId={projectId} canViewPartnership={hasRole(user, PARTNERSHIP_VIEW_ROLES)} canReceive={hasRole(user, RECEIPT_ROLES)} canSpend={hasRole(user, EXPENSE_ROLES)} />;
    case "budget":
    case "line-items":
      return <BudgetSection project={project} timeline={tab === "line-items"} />;
    case "conversation":
      return <ConversationSection projectId={projectId} user={user} type={interactionType} cursor={cursor} />;
    case "reports": {
      const schedule = await loadWorkflow(data.dues());
      return (
        <div className="space-y-4">
          {schedule.state === "ready" || schedule.state === "empty" ? <ProjectReportSchedule dues={schedule.state === "ready" ? schedule.data.dues : []} projectId={projectId} />
            : <WorkflowState state={schedule.state} empty="" error="Could not load the report schedule." />}
          <ReportsSection projectId={projectId} canDraft={user.role === "ops"} cursor={reportCursor} tab />
        </div>
      );
    }
    case "history": {
      const [{ submissions }, { reports }] = await Promise.all([data.submissions(), data.reports()]).catch(handleAccessError);
      return <ProjectHistory project={project} submissions={submissions} reports={reports} />;
    }
    case "team":
      return <TeamSection project={project} />;
    case "overview": {
      const [{ kpis }, finances, comments, { submissions }] = await Promise.all([
        data.kpis(), data.finances(), data.comments(), data.submissions(),
      ]).catch(handleAccessError);
      return (
        <>
          <ProjectGlance project={project} />
          <ProjectWorkspaceOverview project={project} kpis={kpis} finances={finances} comments={comments} submissions={submissions} />
          <KpiProgressCard projectId={projectId} />
        </>
      );
    }
  }
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { project } = await apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(id)}`).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 403) notFound();
    return handleAccessError(error);
  });
  const { sites } = await apiGet<{ sites: SiteRow[] }>(`/api/projects/${encodeURIComponent(project.id)}/sites`).catch(handleAccessError);
  const locations = [...new Set(sites.flatMap((site) => !site.archivedAt && site.state ? [site.state] : []))];
  const path = `/projects/${encodeURIComponent(project.id)}`;
  const tab = projectTab(query.tab);
  const reportCursor = pageQuerySchema.shape.cursor.safeParse(query.reportCursor);
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;
  const pm = project.members.filter((item) => item.role === "PARTNERSHIP_MANAGER").map((item) => item.name).join(", ");
  const ops = project.members.filter((item) => item.role === "OPS_MANAGER").map((item) => item.name).join(", ");

  return (
    <div className="space-y-6" data-project-section={tab}>
      <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code }]}
        title={<span className="break-words">{project.name}</span>}
        meta={<ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />}
        description={
          <span className="flex flex-wrap gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5"><Building2 className="size-4 shrink-0" aria-hidden="true" />{project.partners.join(", ") || "No CSR partner"}</span>
            {locations.length ? <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 shrink-0" aria-hidden="true" />{locations.join(", ")}</span> : null}
            <span className="inline-flex items-center gap-1.5 tabular-nums"><CalendarRange className="size-4 shrink-0" aria-hidden="true" />{formatDate(project.startDate)} – {formatDate(project.endDate)}</span>
            <ProjectSectionLink href={`${path}#team`} className="inline-flex items-center gap-1.5 text-indigo-700 hover:underline"><Users className="size-4 shrink-0" aria-hidden="true" />PM · {pm || "Unassigned"} / Ops · {ops || "Unassigned"}</ProjectSectionLink>
          </span>
        }
        actions={
          <>
            {hasRole(user, MANAGER_ROLES) ? <ProjectSectionLink href={`${path}?tab=commitments`} className={buttonVariants({ variant: "outline" })}><FilePenLine aria-hidden="true" /> Log commitment change</ProjectSectionLink> : null}
            {user.role === "ops" ? <ProjectSectionLink href={`${path}?tab=reports#draft-report`} className={buttonVariants()}><FileText aria-hidden="true" /> Draft donor report</ProjectSectionLink> : null}
            {(user.role === "ops" || user.role === "partnership") ? <ProjectSectionLink href={`/requests?projectId=${encodeURIComponent(project.id)}`} className={buttonVariants({ variant: "outline" })}>Change requests</ProjectSectionLink> : null}
          </>
        }
      />
      {(user.role === "ops" || user.role === "partnership") ? <EscalateProject key={project.id} projectId={project.id} role={user.role} /> : null}
      <nav aria-label="Project sections" className="border-t border-slate-200 pt-1">
        <div className="flex gap-5 overflow-x-auto px-1">
          {TABS.map(({ key, label, Icon }) => {
            const active = key === tab;
            const count = key === "milestones" ? project.milestones.length
              : key === "kpis" ? project.kpis.length
              : key === "team" ? project.members.length : null;
            return (
              <ProjectSectionLink
                key={key}
                aria-current={active ? "page" : undefined}
                href={key === "overview" ? path : `${path}?tab=${key}`}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-2 rounded-none border-b-2 px-1 py-3 text-xs font-medium transition-colors sm:text-sm",
                  active ? "rounded-t-md border-nirmaan-yellow bg-nirmaan-blue px-2 text-white" : "border-transparent text-slate-500 hover:border-indigo-400 hover:text-slate-900"
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
                {count === null ? null : <span className="rounded-full bg-indigo-50 px-1.5 text-xs text-indigo-700 tabular-nums">{count}</span>}
                <LinkPendingIndicator />
              </ProjectSectionLink>
            );
          })}
        </div>
      </nav>
      </section>
      <Suspense key={`${project.id}:${tab}:${corrects ?? ""}:${query.type ?? ""}:${query.cursor ?? ""}:${query.reportCursor ?? ""}`} fallback={<PageLoading label={`Loading ${TABS.find((item) => item.key === tab)?.label ?? "team"}`} />}>
        <Section tab={tab} project={project} user={user} corrects={corrects} interactionType={query.type} cursor={query.cursor} reportCursor={reportCursor.success ? reportCursor.data : undefined} />
      </Suspense>
    </div>
  );
}
