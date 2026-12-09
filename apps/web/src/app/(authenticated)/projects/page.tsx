import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { MANAGER_ROLES, ROLES, hasRole, type DashboardSummary } from "@nirman/shared";
import { loadPortfolio } from "@/components/projects/portfolio-data";
import { ProjectPortfolio } from "@/components/projects/project-portfolio";
import styles from "@/components/projects/workspace.module.css";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ProjectsPage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");
  const { rows, dues } = await apiGet<DashboardSummary>("/api/dashboard/summary")
    .then((summary) => loadPortfolio(summary)).catch(handleAccessError);
  return (
    <div className={`${styles.workspace} space-y-6`}>
      <PageHeader
        title={user.role === "ops" ? "Projects" : "Project portfolio"}
        description="Track milestones, project health, and upcoming deliverables across CSR-funded programs."
        actions={hasRole(user, MANAGER_ROLES) ? (
          <Link href="/projects/new" className={buttonVariants()}><Plus aria-hidden="true" /> Create project</Link>
        ) : null}
      />
      <ProjectPortfolio rows={rows} dues={dues} />
    </div>
  );
}
