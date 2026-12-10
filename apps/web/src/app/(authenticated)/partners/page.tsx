import Link from "next/link";
import { Building2, FolderKanban, Handshake, Landmark, Plus } from "lucide-react";
import type { PartnerDetail, PartnerListItem } from "@nirman/shared";
import { formatCurrencyTotals } from "@/components/partners/money";
import { PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListFilter, type FilterableRow } from "@/components/ui/list-filter";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TD, TH, TR, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";
import { canManageInUi } from "@/lib/ui-permissions";
import { cn } from "@/lib/utils";

export default async function PartnersPage() {
  const { user } = await requireManagerSession();
  const canManage = canManageInUi(user);
  const { partners } = await apiGet<{ partners: PartnerListItem[] }>("/api/partners");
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
    return {
      id: partner.id,
      searchText: [partner.name, partner.contactName ?? "", partner.contactEmail ?? ""].join(" "),
      row: (
        <TR key={partner.id}>
          <TD>
            <Link href={`/partners/${partner.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
              {partner.name}
            </Link>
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
        eyebrow="FUNDING & PARTNERS"
        title="Partners"
        description={`${partners.length} ${partners.length === 1 ? "partner" : "partners"} supporting Nirmaan projects.`}
        actions={
          canManage ? (
            <a href="#add-partner" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Add partner
            </a>
          ) : undefined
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
          description={canManage ? "No partners yet. Add the first one below." : "No partners recorded yet."}
          action={
            canManage ? (
              <a href="#add-partner" className={buttonVariants({ variant: "outline" })}>
                <Plus aria-hidden="true" />
                Add partner
              </a>
            ) : undefined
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

      {canManage ? (
        <PartnerForm
          cardId="add-partner"
          title="Add a partner"
          description="Record the partner organisation and primary contact person."
        />
      ) : null}
    </>
  );
}
