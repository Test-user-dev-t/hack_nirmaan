import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import {
  MANAGER_ROLES,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  formatDate,
  hasRole,
  type ProjectListItem,
} from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListFilter, type FilterableRow } from "@/components/ui/list-filter";
import { PageHeader } from "@/components/ui/page-header";
import { TD, TH, TR } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ProjectsPage() {
  const { user } = await requireServerSession();
  const { projects } = await apiGet<{ projects: ProjectListItem[] }>("/api/projects");
  const canCreate = hasRole(user, MANAGER_ROLES);
  const newButton = canCreate ? (
    <Link href="/projects/new" className={buttonVariants()}>
      <Plus aria-hidden="true" />
      New project
    </Link>
  ) : null;

  const statusOptions = PROJECT_STATUSES.map((status) => ({
    value: status,
    label: PROJECT_STATUS_LABELS[status],
  }));

  const rows: FilterableRow[] = projects.map((project) => ({
    id: project.id,
    searchText: [project.name, project.code, ...project.partners].join(" "),
    filterValue: project.status,
    row: (
      <TR key={project.id}>
        <TD>
          <Link href={`/projects/${project.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
            {project.name}
          </Link>
          <span className="block text-xs text-slate-500">{project.code}</span>
        </TD>
        <TD className="hidden md:table-cell">{project.partners.join(", ") || "None"}</TD>
        <TD className="hidden sm:table-cell tabular-nums">
          {project.nextMilestoneDate ? formatDate(project.nextMilestoneDate) : "None upcoming"}
        </TD>
        <TD>
          <ProjectStatusBadge status={project.status} label={PROJECT_STATUS_LABELS[project.status]} />
        </TD>
      </TR>
    ),
  }));

  return (
    <AppShell user={user}>
      <PageHeader
        title="Projects"
        description={`${projects.length} ${projects.length === 1 ? "project" : "projects"} you can see.`}
        actions={newButton}
      />
      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects yet" description="You are not a member of any project yet." />
      ) : (
        <ListFilter
          title="All projects"
          description="Open a project to view milestones, KPIs, progress updates, and donor reports."
          caption="Projects"
          headers={
            <tr>
              <TH>Project</TH>
              <TH className="hidden md:table-cell">Partner</TH>
              <TH className="hidden sm:table-cell">Next milestone</TH>
              <TH>State</TH>
            </tr>
          }
          rows={rows}
          itemLabel="projects"
          searchLabel="Search projects"
          searchPlaceholder="Name, code, or partner..."
          filterLabel="State"
          filterAllLabel="All states"
          filterOptions={statusOptions}
          emptyTitle="No projects match"
        />
      )}
    </AppShell>
  );
}
