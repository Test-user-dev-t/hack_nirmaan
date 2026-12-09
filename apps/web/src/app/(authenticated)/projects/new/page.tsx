import Link from "next/link";
import { redirect } from "next/navigation";
import { Landmark } from "lucide-react";
import { MANAGER_ROLES, hasRole, type CreateProjectOptions } from "@nirman/shared";
import { CreateProjectForm } from "@/components/projects/create-project-form";
import styles from "@/components/projects/workspace.module.css";
import { handleAccessError } from "@/lib/access";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function NewProjectPage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, MANAGER_ROLES)) {
    redirect("/forbidden");
  }
  const options = await apiGet<CreateProjectOptions>("/api/projects/options").catch(handleAccessError);

  return (
    <div className={`${styles.workspace} space-y-6`}>
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: "Create project" }]}
        title="Create project & digital handover"
        description="Establish donor commitments, milestones, and impact indicators before handing over to field operations."
      />
      {options.grants.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No partner grant yet"
          description="There is no partner grant yet. A grant must be added before a project can be created."
          action={
            <Link href="/partners" className={buttonVariants({ variant: "outline" })}>
              Go to partners
            </Link>
          }
        />
      ) : (
        <CreateProjectForm
          {...options}
          currentUserId={user.id}
          creatorAlwaysMember={user.role !== "admin"}
        />
      )}
    </div>
  );
}
