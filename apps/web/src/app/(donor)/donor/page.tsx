import type { Metadata } from "next";
import type { DonorOverview } from "@nirman/shared";
import { donorGet } from "@/components/donor/api";
import { FundedProjects } from "@/components/donor/funded-projects";

export const metadata: Metadata = { title: "Funded projects" };

export default async function DonorOverviewPage() {
  const data = await donorGet<DonorOverview>("/api/donor/overview");
  return <FundedProjects data={data} />;
}
