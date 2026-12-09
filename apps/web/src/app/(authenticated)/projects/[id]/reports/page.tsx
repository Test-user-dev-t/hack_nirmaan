import { REPORT_ROLES, hasRole } from "@nirman/shared";
import { ReportsSection } from "@/components/reports/reports-section";
import { PageHeader } from "@/components/ui/page-header";
import { requireServerSession } from "@/lib/session";

export default async function ReportsPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireServerSession();
  const { id } = await params;
  return (
    <>
      <PageHeader crumbs={[{ label: "Projects", href: "/projects" }, { label: "Project", href: `/projects/${id}` }, { label: "Reports" }]} title="Donor reports" />
      <ReportsSection projectId={id} canGenerate={hasRole(user, REPORT_ROLES)} />
    </>
  );
}
