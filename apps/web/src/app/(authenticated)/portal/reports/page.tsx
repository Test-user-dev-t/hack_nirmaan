import { PageHeader } from "@/components/ui/page-header";
import { ReportList } from "@/components/portal/report-list";
import type { PortalReportPage } from "@/components/portal/types";
import { getPortalData } from "../data";

export default async function DonorReportsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const query = new URLSearchParams({ limit: "15" });
  if (cursor) query.set("cursor", cursor);
  const result = await getPortalData<PortalReportPage>(`/api/donor/reports?${query}`);

  return (
    <>
      <PageHeader crumbs={[{ label: "Funder portal", href: "/portal" }, { label: "Issued reports" }]} title="Issued reports" />
      <ReportList result={result} path="/portal/reports" cursor={cursor} />
    </>
  );
}
