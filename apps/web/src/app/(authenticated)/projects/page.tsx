import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import {
  MANAGER_ROLES,
  hasRole,
  homePathFor,
  isStaffRole,
  projectListQuerySchema,
  type ProjectListFilters,
  type ProjectListResponse,
} from "@nirman/shared";
import { ProjectsPortfolio } from "@/components/projects/projects-portfolio";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));

  const { q, health, programId, status, sort } = await searchParams;
  const parsed = projectListQuerySchema.safeParse({ q, health, programId, status, sort });
  const filters: ProjectListFilters = parsed.success ? parsed.data : {};
  const query = new URLSearchParams();
  for (const key of ["q", "health", "programId", "status", "sort"] as const) {
    const value = filters[key];
    if (value) query.set(key, value);
  }
  const queryString = query.toString();
  const result = await apiGet<ProjectListResponse>(`/api/projects?${queryString}`);
  const canCreate = hasRole(user, MANAGER_ROLES);

  return (
    <>
      <PageHeader
        title="Projects"
        actions={
          canCreate ? (
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              New project
            </Link>
          ) : null
        }
      />
      <ProjectsPortfolio key={queryString} initial={result} filters={filters} queryString={queryString} />
    </>
  );
}
