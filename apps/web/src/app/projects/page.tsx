import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import {
  MANAGER_ROLES,
  PROJECT_STATUS_LABELS,
  formatDate,
  hasRole,
  type ProjectListItem,
} from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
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
        <Card className="overflow-hidden">
          <Table caption="Projects">
            <THead className="border-t-0">
              <tr>
                <TH>Project</TH>
                <TH className="hidden md:table-cell">Partner</TH>
                <TH className="hidden sm:table-cell">Next milestone</TH>
                <TH>State</TH>
              </tr>
            </THead>
            <TBody>
              {projects.map((project) => (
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
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </AppShell>
  );
}
