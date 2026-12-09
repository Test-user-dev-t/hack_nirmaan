import { PartnerDeadlines } from "@/components/partners/partner-portfolio";
import { apiGet } from "@/lib/api-server";
import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { Building2, FileText, FolderKanban, Landmark, Lock, Mail, Plus, User, Wallet } from "lucide-react";
import { MANAGER_ROLES, hasRole, formatDate, type FunderPortfolio, type PartnerDetail } from "@nirman/shared";
import { RemainingMoney, Money, formatCurrencyTotals, formatRemainingTotals } from "@/components/partners/money";
import { GrantForm, PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { getOr404, requirePartnershipViewSession } from "@/lib/manager-page";
import { cn } from "@/lib/utils";

export default async function PartnerPage({ params }: { params: Promise<{ partnerId: string }> }) {
  const { user } = await requirePartnershipViewSession();
  const canManage = hasRole(user, MANAGER_ROLES);
  const { partnerId } = await params;
  const [{ partner }, portfolio] = await Promise.all([
    getOr404<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(partnerId)}`),
    apiGet<FunderPortfolio>("/api/partners/portfolio").catch(() => null),
  ]);
  const deadlines = portfolio?.funders.find((row) => row.partnerId === partnerId);

  const committed = formatCurrencyTotals(partner.grants.map((g) => ({ currency: g.currency, amount: g.totalAmount })));
  const allocated = formatCurrencyTotals(partner.grants.map((g) => ({ currency: g.currency, amount: g.allocated })));
  const remaining = formatRemainingTotals(partner.grants.map((g) => ({ currency: g.currency, amount: g.remaining })));

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Partners", href: "/partners" }, { label: partner.name }]}
        title={partner.name}
        meta={
          <Badge variant="secondary">
            <Building2 aria-hidden="true" />
            {partner.grantCount} {partner.grantCount === 1 ? "grant" : "grants"}
          </Badge>
        }
        description={
          partner.contactName || partner.contactEmail ? (
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              {partner.contactName ? (
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {partner.contactName}
                </span>
              ) : null}
              {partner.contactEmail ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {partner.contactEmail}
                </span>
              ) : null}
            </span>
          ) : (
            "No contact details recorded."
          )
        }
        actions={
          <>
          <Link href={`/partners/${partner.id}/report`} className={buttonVariants({ variant: "outline" })}>
            <FileText aria-hidden="true" />
            Partner report
          </Link>
          {canManage ? <a href="#add-grant" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            Add grant
          </a> : null}
          </>
        }
      />

      <section aria-label="Grant totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="Total committed" value={committed} icon={Landmark} tone="indigo" hint={`${partner.grantCount} grant${partner.grantCount === 1 ? "" : "s"}`} />
        <StatCard label="Allocated to projects" value={allocated} icon={FolderKanban} tone="slate" hint={`${partner.projectCount} project${partner.projectCount === 1 ? "" : "s"}`} />
        <StatCard
          label="Unallocated remaining"
          value={remaining.label}
          icon={Wallet}
          tone={remaining.isOverAllocated ? "red" : remaining.hasRemaining ? "emerald" : "slate"}
        />
      </section>

      {deadlines ? <PartnerDeadlines portfolio={deadlines} /> : (
        <Alert variant="warning" role="status">Partnership deadlines could not be loaded.</Alert>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Grants</CardTitle>
          <CardDescription>Open a grant to allocate funds to projects or edit dates and amounts.</CardDescription>
        </CardHeader>
        {partner.grants.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={Landmark}
              title="No grants yet"
              description={canManage ? "Add a grant below to record funds committed by this partner." : undefined}
              action={canManage ? (
                <a href="#add-grant" className={buttonVariants({ variant: "outline" })}>
                  <Plus aria-hidden="true" />
                  Add grant
                </a>
              ) : undefined}
            />
          </CardContent>
        ) : (
          <>
            <Table caption={`Grants from ${partner.name}`}>
              <THead>
                <tr>
                  <TH>Grant</TH>
                  <TH className="hidden sm:table-cell">Dates</TH>
                  <TH className={numeric}>Amount</TH>
                  <TH className={cn(numeric, "hidden md:table-cell")}>Allocated</TH>
                  <TH className={numeric}>Left</TH>
                </tr>
              </THead>
              <TBody>
                {partner.grants.map((grant) => (
                  <TR key={grant.id}>
                    <TD>
                      <Link href={`/grants/${grant.id}`} className="font-medium text-slate-900 hover:text-indigo-700">
                        {grant.title}
                      </Link>
                      {grant.agreementRef ? (
                        <span className="block text-xs text-slate-500">Ref: {grant.agreementRef}</span>
                      ) : null}
                    </TD>
                    <TD className="hidden sm:table-cell tabular-nums">
                      {formatDate(grant.startDate)} to {grant.endDate ? formatDate(grant.endDate) : "open"}
                    </TD>
                    <TD className={numeric}>
                      <Money currency={grant.currency} value={grant.totalAmount} />
                    </TD>
                    <TD className={cn(numeric, "hidden md:table-cell")}>
                      <Money currency={grant.currency} value={grant.allocated} />
                    </TD>
                    <TD className={numeric}>
                      <RemainingMoney currency={grant.currency} value={grant.remaining} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <div className="h-2" />
          </>
        )}
      </Card>

      {canManage ? (
        <GrantForm
          partnerId={partner.id}
          cardId="add-grant"
          title="Add a grant"
          description="Record the sanctioned grant amount, currency, and agreement period."
        />
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Projects funded</CardTitle>
          <CardDescription>Projects linked to this partner&apos;s grants.</CardDescription>
        </CardHeader>
        {partner.projects.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FolderKanban}
              title="No projects funded yet"
              description="No projects are funded by this partner yet."
            />
          </CardContent>
        ) : (
          <>
            <Table caption={`Projects funded by ${partner.name}`}>
              <THead>
                <tr>
                  <TH>Project</TH>
                  <TH className="text-right">Access</TH>
                </tr>
              </THead>
              <TBody>
                {partner.projects.map((project, index) => (
                  <TR key={project.projectId ?? `hidden-${index}`}>
                    <TD>
                      {project.projectId ? (
                        <Link href={`/projects/${project.projectId}`} className="font-medium text-slate-900 hover:text-indigo-700">
                          {project.label}
                        </Link>
                      ) : (
                        <span className="text-slate-500">{project.label}</span>
                      )}
                    </TD>
                    <TD className="text-right">
                      {project.projectId ? (
                        <Badge variant="info">
                          <FolderKanban aria-hidden="true" />
                          Visible
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          <Lock aria-hidden="true" />
                          Restricted
                        </Badge>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <div className="h-2" />
          </>
        )}
      </Card>

      {canManage ? (
        <PartnerForm
          partnerId={partner.id}
          values={partner}
          title="Partner details"
          description="Update the organisation name or primary contact."
        />
      ) : null}
    </>
  );
}
