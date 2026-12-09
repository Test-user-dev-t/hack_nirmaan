import type { Metadata } from "next";
import type { DonorReportItem } from "@nirman/shared";
import { donorGet } from "@/components/donor/api";
import { IssuedReports } from "@/components/donor/issued-reports";
import { DonorHeading, VerificationNote } from "@/components/donor/portal-ui";

export const metadata: Metadata = { title: "Issued donor reports" };

export default async function DonorReportsPage() {
  const { reports } = await donorGet<{ reports: DonorReportItem[] }>("/api/donor/reports");

  return (
    <>
      <DonorHeading title="Issued donor reports" />
      <VerificationNote>
        Nirmaan’s partnerships team checks the progress figures before a report is issued. Each PDF preserves the verified figures for its reporting period.
      </VerificationNote>
      <IssuedReports reports={reports} />
    </>
  );
}
