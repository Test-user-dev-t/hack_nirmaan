import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { REVIEWER_ROLES, hasRole, type ProjectListItem } from "@nirman/shared";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ReviewHistoryPage() {
  const { user } = await requireServerSession();
  if (!hasRole(user, REVIEWER_ROLES)) redirect("/forbidden");
  const { projects } = await apiGet<{ projects: ProjectListItem[] }>("/api/projects").catch(handleAccessError);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Review queue", href: "/reviews" }, { label: "History" }]}
        title="Review history"
        description="Choose a project to see approved updates, correction requests, and supporting evidence."
        actions={<Link href="/reviews" className={buttonVariants({ variant: "outline" })}>Review queue</Link>}
      />
      {projects.length ? (
        <Card>
          <ul className="divide-y divide-border">
            {projects.map((project) => (
              <li key={project.id}>
                <Link href={`/projects/${project.id}/submissions`} className="block rounded-lg px-5 py-4 hover:bg-success-muted">
                  <span className="block text-sm font-semibold">{project.name}</span>
                  <span className="block text-xs text-muted-foreground">{[project.code, ...project.partners].join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : <EmptyState icon={ClipboardList} title="No projects available" description="Projects you can review will appear here." />}
    </>
  );
}
