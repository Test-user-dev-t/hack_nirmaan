import { redirect } from "next/navigation";
import {
  MANAGER_ROLES,
  hasRole,
  isStaffRole,
  homePathFor,
  type ProgramTemplateSummary,
} from "@nirman/shared";
import { ProgramsWorkspace } from "@/components/programs/programs-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ProgramsPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const { templates } = await apiGet<{ templates: ProgramTemplateSummary[] }>("/api/programs?includeArchived=true");

  return (
    <>
      <PageHeader
        title="Programmes"
        description="Standard Nirmaan blueprints (Education, Skilling, Health) and cross-project impact roll-ups."
      />
      <ProgramsWorkspace
        initialTemplates={templates}
        canManage={hasRole(user, MANAGER_ROLES)}
      />
    </>
  );
}
