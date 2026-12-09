import Link from "next/link";
import { redirect } from "next/navigation";
import { MANAGER_ROLES, hasRole, type ProjectDetail } from "@nirman/shared";
import { ProjectPlanImport } from "@/components/projects/project-plan-import";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";

export default async function ProjectPlanImportPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireServerSession();
  const { id } = await params;
  if (!hasRole(user, MANAGER_ROLES)) redirect("/forbidden");
  let project: ProjectDetail;
  try {
    project = (await apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(id)}`)).project;
  } catch (error) {
    handleAccessError(error);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code, href: `/projects/${project.id}?tab=milestones` }, { label: "Import plan" }]}
        title="Import project plan"
        description="Bring milestones, activity plans, and indicator commitments over from a spreadsheet."
        actions={<Link href={`/projects/${project.id}?tab=milestones`} className="text-sm font-medium text-indigo-700 hover:underline">Back to milestones</Link>}
      />
      <ProjectPlanImport projectId={project.id} projectName={project.name} />
    </div>
  );
}
