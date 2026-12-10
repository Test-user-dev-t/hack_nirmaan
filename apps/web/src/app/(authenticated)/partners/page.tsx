import Link from "next/link";
import { CalendarClock, Handshake } from "lucide-react";
import {
  FUND_ORIGIN_LABELS, PARTNER_KIND_LABELS, decodeCursor, encodeCursor, formatDate,
  type FunderPortfolio, type PageInfo, type PartnerDetail, type PartnerListItem,
} from "@nirman/shared";
import { formatCurrencyTotals } from "@/components/partners/money";
import { PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ q?: string; cursor?: string }> }) {
  await requireManagerSession();
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const cursor = typeof query.cursor === "string" && decodeCursor(query.cursor) !== null ? query.cursor : undefined;
  const offset = decodeCursor(cursor) ?? 0;
  const params = new URLSearchParams({ limit: "24", ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) });
  const [{ partners, page }, portfolio] = await Promise.all([
    apiGet<{ partners: PartnerListItem[]; page: PageInfo }>(`/api/partners?${params}`),
    apiGet<FunderPortfolio>("/api/partners/portfolio"),
  ]);
  const portfolioMap = new Map(portfolio.funders.map((funder) => [funder.partnerId, funder]));
  const details = await Promise.all(partners.map(({ id }) =>
    apiGet<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(id)}`).then(({ partner }) => partner)
  ));

  function pageHref(nextCursor: string | null) {
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...(nextCursor ? { cursor: nextCursor } : {}) });
    return params.size ? `/partners?${params}` : "/partners";
  }

  return (
    <>
      <PageHeader title="Partners" description="Open a funder to see their grants, upcoming deadlines and questions."
        actions={<>
          <Link href="/partners/reports" className={buttonVariants()}><CalendarClock aria-hidden="true" /> Reports due</Link>
          <FormDrawerButton variant="outline" buttonLabel="Add partner" title="Add a partner"
            description="Record the funder and their primary contact."><PartnerForm /></FormDrawerButton>
        </>}
      />
      <form action="/partners" className="flex flex-wrap items-end gap-2">
        <div className="w-full space-y-1 sm:w-80">
          <Label htmlFor="partner-search">Search partners</Label>
          <Input id="partner-search" name="q" type="search" placeholder="Name or contact" defaultValue={q} />
        </div>
        <Button type="submit" variant="outline">Search</Button>
        {q ? <Link href="/partners" className={buttonVariants({ variant: "ghost" })}>Clear search</Link> : null}
      </form>
      {details.length === 0 ? (
        <EmptyState icon={Handshake} title={q ? "No partners match" : "No partners yet"}
          description={q ? "Try a different name or contact." : "Add a partner to start tracking their grants and reports."} />
      ) : (
        <ul aria-label="Funders" className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {details.map((partner) => {
            const funder = portfolioMap.get(partner.id);
            const committed = formatCurrencyTotals(partner.grants.map(({ currency, totalAmount }) => ({ currency, amount: totalAmount })));
            return (
              <li key={partner.id}>
                <Card><CardContent className="space-y-2 pt-5">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2 className="font-semibold"><Link href={`/partners/${partner.id}`} className="text-indigo-700 underline">{partner.name}</Link></h2>
                    <Badge variant="outline">{PARTNER_KIND_LABELS[partner.kind]}</Badge>
                    {partner.grants.some((grant) => grant.fundOrigin === "FCRA") ? <Badge variant="default">{FUND_ORIGIN_LABELS.FCRA}</Badge> : null}
                  </div>
                  <p className="text-sm text-slate-700">{committed} committed · {partner.grantCount} {partner.grantCount === 1 ? "grant" : "grants"} · {partner.projectCount} {partner.projectCount === 1 ? "project" : "projects"}</p>
                  <p className="break-words text-sm text-slate-600">{[partner.contactName, partner.contactEmail].filter(Boolean).join(" · ") || "No contact details"}</p>
                  <div className="flex flex-wrap gap-2">
                    {funder?.overdueInstalments ? <Badge variant="danger">{funder.overdueInstalments} overdue {funder.overdueInstalments === 1 ? "instalment" : "instalments"}</Badge> : null}
                    {funder?.overdueReports ? <Badge variant="warning">{funder.overdueReports} overdue {funder.overdueReports === 1 ? "report" : "reports"}</Badge> : null}
                  </div>
                  {funder?.nextReport ? <p className="text-sm text-slate-600">Next report · {formatDate(funder.nextReport.dueOn)}</p> : null}
                </CardContent></Card>
              </li>
            );
          })}
        </ul>
      )}
      {offset || page.nextCursor ? (
        <nav aria-label="Partner pages" className="flex flex-wrap gap-2">
          {offset > 0 ? <Link href={pageHref(offset > page.limit ? encodeCursor(offset - page.limit) : null)} className={buttonVariants({ variant: "outline" })}>Previous page</Link> : null}
          {page.nextCursor ? <Link href={pageHref(page.nextCursor)} className={buttonVariants({ variant: "outline" })}>Next page</Link> : null}
        </nav>
      ) : null}
    </>
  );
}
