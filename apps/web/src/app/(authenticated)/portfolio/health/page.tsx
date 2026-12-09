import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ROLES,
  hasRole,
  portfolioRagQuerySchema,
  type PortfolioRagResponse,
} from "@nirman/shared";
import { PortfolioRag } from "@/components/dashboard/portfolio-rag";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Portfolio health" };

export default async function PortfolioHealthPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");

  const { vertical, donor, district, rag } = await searchParams;
  const parsed = portfolioRagQuerySchema.safeParse({ vertical, donor, district });
  const filters = parsed.success ? parsed.data : {};
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  const data = await apiGet<PortfolioRagResponse>(`/api/portfolio/rag?${query}`).catch(handleAccessError);

  return (
    <>
      <PageHeader
        title="Portfolio health"
        description="See which projects are on track, at risk, overdue or complete based on their line items."
        actions={<Link className={buttonVariants({ variant: "outline" })} href="/projects">Projects</Link>}
      />
      {parsed.success ? null : <p role="alert">Some filters were invalid. Showing all projects you can see.</p>}
      <PortfolioRag data={data} filters={filters} rag={rag === "RED" || rag === "AMBER" ? rag : undefined} />
    </>
  );
}
