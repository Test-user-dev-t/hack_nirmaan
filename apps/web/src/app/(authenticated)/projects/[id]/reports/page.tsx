import { redirect } from "next/navigation";
import { ROLES, hasRole, pageQuerySchema } from "@nirman/shared";
import { ReportsSection } from "@/components/reports/reports-section";
import { PageHeader } from "@/components/ui/page-header";
import { requireServerSession } from "@/lib/session";

export default async function ReportsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reportCursor?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const cursor = pageQuerySchema.shape.cursor.safeParse(query.reportCursor);
  return (
    <>
      <PageHeader crumbs={[{ label: "Projects", href: "/projects" }, { label: "Project", href: `/projects/${id}` }, { label: "Reports" }]} title="Donor reports" />
      <ReportsSection projectId={id} canDraft={user.role === "ops"} cursor={cursor.success ? cursor.data : undefined} />
    </>
  );
}
