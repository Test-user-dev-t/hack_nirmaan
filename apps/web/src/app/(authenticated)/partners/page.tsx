import Link from "next/link";
import { Building2, FolderKanban, Handshake, Landmark } from "lucide-react";
import {
  FUND_ORIGIN_LABELS,
  PARTNER_KIND_LABELS,
  formatDate,
  type FunderPortfolio,
  type PartnerDetail,
  type PartnerListItem,
} from "@nirman/shared";
import { formatCurrencyTotals } from "@/components/partners/money";
import { PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { ListFilter, type FilterableRow } from "@/components/ui/list-filter";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TD, TH, TR, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";
import { cn } from "@/lib/utils";

export default async function PartnersPage() {
  await requireManagerSession();
  const [{ partners }, portfolio] = await Promise.all([
    apiGet<{ partners: PartnerListItem[] }>("/api/partners?limit=100"),
    apiGet<FunderPortfolio>("/api/partners/portfolio").catch(() => ({ funders: [] })),
  ]);
  const portfolioMap = new Map(portfolio.funders.map((f) => [f.partnerId, f]));
  // Fetches per-partner details for grant totals while the partner count is small.
  const details = await Promise.all(
    partners.map((partner) =>
      apiGet<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(partner.id)}`).then((r) => r.partner)
    )
  );
  const allGrants = details.flatMap((partner) => partner.grants);
  const totalGrants = details.reduce((sum, partner) => sum + partner.grantCount, 0);
  const totalProjects = details.reduce((sum, partner) => sum + partner.projectCount, 0);
  const committedSummary = formatCurrencyTotals(
    allGrants.map((grant) => ({ currency: grant.currency, amount: grant.totalAmount }))
  );

  const rows: FilterableRow[] = details.map((partner) => {
    const contact = [partner.contactName, partner.contactEmail].filter(Boolean).join(" · ");
    const committed = formatCurrencyTotals(
      partner.grants.map((grant) => ({ currency: grant.currency, amount: grant.totalAmount }))
    );
    const pf = portfolioMap.get(partner.id);
    const origins = [...new Set(partner.grants.map((g) => g.fundOrigin))];
    return {
      id: partner.id,
      searchText: [partner.name, PARTNER_KIND_LABELS[partner.kind], partner.contactName ?? "", partner.contactEmail ?? ""].join(" "),
      row: (
        <TR key={partner.id}>
          <TD>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/partners/${partner.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                {partner.name}
              </Link>
              <Badge variant="outline">{PARTNER_KIND_LABELS[partner.kind]}</Badge>
              {origins.includes("FCRA") ? (
                <Badge variant="default">{FUND_ORIGIN_LABELS.FCRA}</Badge>
              ) : null}
              {pf && pf.overdueInstalments > 0 ? (
                <Badge variant="danger">{pf.overdueInstalments} overdue tranche{pf.overdueInstalments === 1 ? "" : "s"}</Badge>
              ) : null}
              {pf && pf.overdueReports > 0 ? (
                <Badge variant="warning">{pf.overdueReports} overdue report{pf.overdueReports === 1 ? "" : "s"}</Badge>
              ) : null}
            </div>
            {pf?.nextReport ? (
              <span className="mt-0.5 block text-xs text-slate-500">
                Next report: {pf.nextReport.kindLabel} ({formatDate(pf.nextReport.dueOn)})
              </span>
            ) : null}
            {contact ? (
              <span className="mt-0.5 block text-xs text-slate-500 md:hidden">{contact}</span>
            ) : null}
          </TD>
          <TD className="hidden md:table-cell">
            {contact || <span className="text-slate-400">No contact details</span>}
          </TD>
          <TD className={cn(numeric, "hidden sm:table-cell")}>
            <Badge variant="secondary">
              <Landmark aria-hidden="true" />
              {partner.grantCount}
            </Badge>
          </TD>
          <TD className={cn(numeric, "hidden sm:table-cell")}>{partner.projectCount}</TD>
          <TD className={cn(numeric, "font-medium text-slate-900")}>{committed}</TD>
        </TR>
      ),
    };
  });

  return (
    <>
      <PageHeader
        title="Partners"
        description={`${partners.length} ${partners.length === 1 ? "partner" : "partners"} supporting Nirmaan projects.`}
        actions={
          <FormDrawerButton
            buttonLabel="Add partner"
            title="Add a partner"
            description="Record the CSR or institutional funder and primary contact details."
          >
            <PartnerForm description="Partners hold grants and report obligations." />
          </FormDrawerButton>
        }
      />

      {details.length > 0 ? (
        <section aria-label="Partner summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard label="Partners" value={details.length} icon={Handshake} tone="indigo" />
          <StatCard label="Grants" value={totalGrants} icon={Landmark} tone="slate" />
          <StatCard label="Funded projects" value={totalProjects} icon={FolderKanban} tone="slate" />
          <StatCard label="Total committed" value={committedSummary} icon={Building2} tone="emerald" />
        </section>
      ) : null}

      {details.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No partners yet"
          description="No partners yet. Add your first CSR or institutional partner."
          action={
            <FormDrawerButton
              buttonLabel="Add partner"
              title="Add a partner"
              variant="outline"
              description="Record the CSR or institutional funder and primary contact details."
            >
              <PartnerForm />
            </FormDrawerButton>
          }
        />
      ) : (
        <ListFilter
          title="All partners"
          description="Open a partner to manage its grants and project allocations."
          caption="Partners and committed grant funding"
          headers={
            <tr>
              <TH>Partner</TH>
              <TH className="hidden md:table-cell">Contact</TH>
              <TH className={cn(numeric, "hidden sm:table-cell")}>Grants</TH>
              <TH className={cn(numeric, "hidden sm:table-cell")}>Projects</TH>
              <TH className={numeric}>Total committed</TH>
            </tr>
          }
          rows={rows}
          itemLabel="partners"
          searchLabel="Search partners"
          searchPlaceholder="Name or contact..."
          emptyTitle="No partners match"
        />
      )}
    </>
  );
}
