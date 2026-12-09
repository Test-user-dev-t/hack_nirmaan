import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Building2, CalendarRange, FilePenLine, FileText, MapPin, Users } from "lucide-react";
import {
  EXPENSE_ROLES, MANAGER_ROLES, PROJECT_STATUS_LABELS, RECEIPT_ROLES, REPORT_ROLES, ROLES, SUBMITTER_ROLES,
  formatDate, hasRole,
  type ActivityRow, type AuthenticatedUser, type CommentsResponse, type KpiProgress, type ProjectDetail,
  type ProjectMoney, type ReportDueRow, type ReportListItem, type SiteRow, type SubmissionListItem,
} from "@nirman/shared";
import { KpiProgressCard } from "@/components/dashboard/kpi-progress-card";
import { FundsSection } from "@/components/money/funds-section";
import { EvidenceSkeleton } from "@/components/feedback/route-skeleton";
import { LoadingRegion, SkeletonCards, SkeletonTable, SkeletonTiles } from "@/components/feedback/skeleton";
import { CommitmentsSection } from "@/components/projects/commitments-section";
import { KpisSection } from "@/components/projects/kpis-section";
import { MilestonesSection } from "@/components/projects/milestones-section";
import { ProjectEvidence, ProjectEvidencePreview, ProjectHistory, ProjectReportSchedule } from "@/components/projects/project-records";
import { ProjectSectionLink } from "@/components/projects/project-section-link";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { ProjectWorkspaceOverview } from "@/components/projects/project-workspace-overview";
import { TeamSection } from "@/components/projects/team-section";
import styles from "@/components/projects/workspace.module.css";
import { ReportsSection } from "@/components/reports/reports-section";
import { ProgressSection } from "@/components/submissions/progress-section";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "commitments", label: "Commitments" },
  { key: "milestones", label: "Milestones & activities" },
  { key: "kpis", label: "Indicators" },
  { key: "progress", label: "Progress" },
  { key: "evidence", label: "Evidence" },
  { key: "funds", label: "Finance" },
  { key: "reports", label: "Reports" },
  { key: "history", label: "History" },
] as const;

type WorkspaceTab = (typeof TABS)[number]["key"] | "team";

function projectTab(tab: string | string[] | undefined): WorkspaceTab {
  if (tab === "team") return "team";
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
    reports: () => apiGet<{ reports: ReportListItem[] }>(`${base}/reports`),
    submissions: () => apiGet<{ submissions: SubmissionListItem[] }>(`${base}/submissions`),
  };
}

async function Section({ tab, project, user, corrects }: {
  tab: WorkspaceTab;
  project: ProjectDetail;
  user: AuthenticatedUser;
  corrects: string | undefined;
}) {
  const canManage = hasRole(user, MANAGER_ROLES);
  const projectId = project.id;
  const data = projectData(projectId);
  switch (tab) {
    case "commitments":
      return <CommitmentsSection project={project} canManage={canManage} />;
    case "milestones": {
      const [{ activities }, discussion] = await Promise.all([data.activities(), data.comments()]).catch(handleAccessError);
      return <MilestonesSection key={projectId} project={project} canManage={canManage} activities={activities} discussion={discussion} />;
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
      return <FundsSection projectId={projectId} canReceive={hasRole(user, RECEIPT_ROLES)} canSpend={hasRole(user, EXPENSE_ROLES)} />;
    case "reports": {
      const { dues } = await data.dues().catch(handleAccessError);
      return (
        <div className="space-y-4">
          <ProjectReportSchedule dues={dues} projectId={projectId} />
          <ReportsSection projectId={projectId} canGenerate={hasRole(user, REPORT_ROLES)} />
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
      return <ProjectWorkspaceOverview project={project} kpis={kpis} finances={finances} comments={comments} submissions={submissions} />;
    }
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
  const corrects = typeof query.corrects === "string" ? query.corrects : undefined;
  const pm = project.members.filter((item) => item.role === "PARTNERSHIP_MANAGER").map((item) => item.name).join(", ");
  const ops = project.members.filter((item) => item.role === "OPS_MANAGER").map((item) => item.name).join(", ");

  return (
    <div className={`${styles.workspace} space-y-5`} data-project-section={tab}>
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
            {hasRole(user, REPORT_ROLES) ? <ProjectSectionLink href={`${path}?tab=reports`} className={buttonVariants()}><FileText aria-hidden="true" /> Generate donor report</ProjectSectionLink> : null}
          </>
        }
      />
      <nav aria-label="Project sections" className="rounded-lg border border-slate-200 bg-white p-1.5">
        <ul className="flex flex-wrap gap-1">
          {TABS.map((item) => {
            const active = item.key === tab;
            return (
              <li key={item.key}>
                <ProjectSectionLink
                  aria-current={active ? "page" : undefined}
                  href={item.key === "overview" ? path : `${path}?tab=${item.key}`}
                  className={cn("block rounded-md px-3 py-2 text-sm font-medium", active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50")}
                >{item.label}</ProjectSectionLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <Suspense key={`${project.id}:${tab}:${corrects ?? ""}`} fallback={<LoadingRegion label={`Loading ${TABS.find((item) => item.key === tab)?.label ?? "team"}`} navigation>
        {tab === "evidence" ? <EvidenceSkeleton />
          : tab === "milestones" ? <SkeletonCards />
          : <>{(tab === "overview" || tab === "kpis" || tab === "funds") && <SkeletonTiles />}<SkeletonTable rows={3} /></>}
      </LoadingRegion>}>
        <Section tab={tab} project={project} user={user} corrects={corrects} />
      </Suspense>
    </div>
  );
}
