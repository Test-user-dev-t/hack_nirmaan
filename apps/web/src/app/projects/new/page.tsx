import Link from "next/link";
import { redirect } from "next/navigation";
import { Landmark } from "lucide-react";
import { MANAGER_ROLES, hasRole, type CreateProjectOptions } from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { CreateProjectForm } from "@/components/projects/create-project-form";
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
  const { grants, users } = await apiGet<CreateProjectOptions>("/api/projects/options");

  return (
    <AppShell user={user}>
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: "New project" }]}
        title="New project"
        description="Set up the project basics, dates, grant funding, and team members."
      />
      {grants.length === 0 ? (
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
          grants={grants}
          users={users}
          currentUserId={user.id}
          creatorAlwaysMember={user.role !== "admin"}
        />
      )}
    </AppShell>
  );
}
