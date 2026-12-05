import Link from "next/link";
import { Building2, FolderKanban, Handshake, Landmark, Plus } from "lucide-react";
import type { PartnerDetail, PartnerListItem } from "@nirman/shared";
import { AppShell } from "@/components/layout/app-shell";
import { formatCurrencyTotals } from "@/components/partners/money";
import { PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { requireManagerSession } from "@/lib/manager-page";
import { cn } from "@/lib/utils";

export default async function PartnersPage() {
  const { user } = await requireManagerSession();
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

  return (
    <AppShell user={user}>
      <PageHeader
        title="Partners"
        description={`${partners.length} ${partners.length === 1 ? "partner" : "partners"} supporting Nirman projects.`}
        actions={
          <a href="#add-partner" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            Add partner
          </a>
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
          description="No partners yet. Add the first one below."
          action={
            <a href="#add-partner" className={buttonVariants({ variant: "outline" })}>
              <Plus aria-hidden="true" />
              Add partner
            </a>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>All partners</CardTitle>
            <CardDescription>Open a partner to manage its grants and project allocations.</CardDescription>
          </CardHeader>
          <Table caption="Partners and committed grant funding">
            <THead>
              <tr>
                <TH>Partner</TH>
                <TH className="hidden md:table-cell">Contact</TH>
                <TH className={cn(numeric, "hidden sm:table-cell")}>Grants</TH>
                <TH className={cn(numeric, "hidden sm:table-cell")}>Projects</TH>
                <TH className={numeric}>Total committed</TH>
              </tr>
            </THead>
            <TBody>
              {details.map((partner) => {
                const contact = [partner.contactName, partner.contactEmail].filter(Boolean).join(" · ");
                const committed = formatCurrencyTotals(
                  partner.grants.map((grant) => ({ currency: grant.currency, amount: grant.totalAmount }))
                );
                return (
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
                );
              })}
            </TBody>
          </Table>
          <div className="h-2" />
        </Card>
      )}

      <PartnerForm
        cardId="add-partner"
        title="Add a partner"
        description="Record the partner organisation and primary contact person."
      />
    </AppShell>
  );
}
