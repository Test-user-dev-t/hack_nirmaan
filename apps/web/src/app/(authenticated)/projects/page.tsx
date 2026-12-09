import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";
import {
  MANAGER_ROLES,
  hasRole,
  homePathFor,
  isStaffRole,
  type PageInfo,
  type ProjectListItem,
} from "@nirman/shared";
import { ProjectsPortfolio } from "@/components/projects/projects-portfolio";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ProjectsPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const { projects, page } = await apiGet<{ projects: ProjectListItem[]; page?: PageInfo }>("/api/projects?limit=50");
  const canCreate = hasRole(user, MANAGER_ROLES);

  return (
    <>
      <PageHeader
        title="Projects"
        description={`${page?.total ?? projects.length} ${(page?.total ?? projects.length) === 1 ? "project" : "projects"} you can see.`}
        actions={
          canCreate ? (
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              New project
            </Link>
          ) : null
        }
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="You are not a member of any project yet."
        />
      ) : (
        <ProjectsPortfolio initialProjects={projects} initialPage={page} />
      )}
    </>
  );
}
