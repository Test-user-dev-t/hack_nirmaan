import type { DonorOverview, DonorReportItem } from "@nirman/shared";
import { DonorPortal } from "@/components/portal/donor-portal";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Funder portal" };

async function loadPortalData() {
  try {
    return await Promise.all([
      apiGet<DonorOverview>("/api/donor/overview"),
      apiGet<{ reports: DonorReportItem[] }>("/api/donor/reports?limit=50"),
    ]);
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function PortalPage() {
  await requireServerSession();
  const [overview, reports] = await loadPortalData();
  return <DonorPortal overview={overview} initialReports={reports.reports} />;
}
