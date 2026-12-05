import Link from "next/link";
import { redirect } from "next/navigation";
import { MANAGER_ROLES, hasRole, type CreateProjectOptions } from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { CreateProjectForm } from "@/components/projects/create-project-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function NewProjectPage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, MANAGER_ROLES)) {
    redirect("/forbidden");
  }
  const { grants, users } = await apiGet<CreateProjectOptions>("/api/projects/options");

  return (
    <AppShell user={user} width="narrow">
        <Link href="/projects" className="text-sm text-indigo-800 hover:underline">
          Back to projects
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>New project</CardTitle>
          </CardHeader>
          <CardContent>
            {grants.length === 0 ? (
              <p className="text-sm text-slate-600">
                There is no partner grant yet. A grant must be added before a project can be created.
              </p>
            ) : (
              <CreateProjectForm
                grants={grants}
                users={users}
                currentUserId={user.id}
                creatorAlwaysMember={user.role !== "admin"}
              />
            )}
          </CardContent>
        </Card>
      </AppShell>
  );
}
