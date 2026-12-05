import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { hasRole } from "@/lib/permissions";
import { requireServerSession } from "@/modules/auth/session";
import { formatDate } from "@/modules/projects/dates";
import { PROJECT_STATUS_LABELS } from "@/modules/projects/labels";
import { listProjects } from "@/modules/projects/queries";
import { MANAGER_ROLES } from "@/modules/projects/service";

export default async function ProjectsPage() {
  const { user } = await requireServerSession();
  const projects = await listProjects(user);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">Projects</h1>
          {hasRole(user, MANAGER_ROLES) ? (
            <Link href="/projects/new" className={buttonVariants()}>
              New project
            </Link>
          ) : null}
        </div>

        {projects.length === 0 ? (
          <p className="text-sm text-slate-600">You are not a member of any project yet.</p>
        ) : (
          <ul className="space-y-3">
            {projects.map((project) => (
              <li key={project.id}>
                <Card>
                  <CardContent className="grid gap-3 p-4 sm:grid-cols-[2fr_1fr_auto_1fr] sm:items-center">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{project.code}</p>
                      <Link
                        href={`/projects/${project.id}`}
                        className="font-medium break-words text-teal-800 underline-offset-2 hover:underline"
                      >
                        {project.name}
                      </Link>
                    </div>
                    <p className="text-sm break-words">
                      <span className="block text-xs text-slate-500">Partner</span>
                      {project.partners.join(", ") || "None"}
                    </p>
                    <Badge variant="secondary" className="justify-self-start">
                      {PROJECT_STATUS_LABELS[project.status]}
                    </Badge>
                    <p className="text-sm">
                      <span className="block text-xs text-slate-500">Next milestone</span>
                      {project.nextMilestoneDate ? formatDate(project.nextMilestoneDate) : "None upcoming"}
                    </p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
