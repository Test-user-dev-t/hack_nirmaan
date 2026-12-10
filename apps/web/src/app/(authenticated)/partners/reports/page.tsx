import { formatDate } from "@nirman/shared";
import { DueReportList, type DueReport } from "@/components/reports/due-report-list";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";

export default async function ReportsDuePage() {
  await requireManagerSession();
  const { asOf, dues } = await apiGet<{ asOf: string; dues: DueReport[] }>("/api/reports/dues");
  return (
    <>
      <PageHeader title="Reports due" crumbs={[{ label: "Partners", href: "/partners" }, { label: "Reports due" }]}
        description={`Prepare reports for upcoming deadlines and issue finished versions. Deadlines as of ${formatDate(asOf)}.`} />
      <DueReportList dues={dues} />
    </>
  );
}
