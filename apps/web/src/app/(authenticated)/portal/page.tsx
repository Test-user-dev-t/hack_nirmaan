import { redirect } from "next/navigation";
import { homePathFor, type DonorOverview, type DonorReportItem } from "@nirman/shared";
import { DonorWorkspace } from "@/components/portal/donor-workspace";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function DonorPortalPage() {
  const { user } = await requireServerSession();
  if (user.role !== "donor") redirect(homePathFor(user.role));

  const [overview, reports] = await Promise.all([
    apiGet<DonorOverview>("/api/donor/overview"),
    apiGet<{ reports: DonorReportItem[] }>("/api/donor/reports?limit=50").then((r) => r.reports),
  ]);

  return <DonorWorkspace overview={overview} reports={reports} />;
}
