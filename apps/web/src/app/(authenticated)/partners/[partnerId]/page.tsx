import Link from "next/link";
import { Building2, FileText, FolderKanban, Landmark, Lock, Mail, User, Wallet } from "lucide-react";
import { formatDate, type PartnerDetail } from "@nirman/shared";
import { FunderTimeline, type FunderTimelineData } from "@/components/partners/funder-timeline";
import { RemainingMoney, Money, formatCurrencyTotals, formatRemainingTotals } from "@/components/partners/money";
import { GrantForm, PartnerForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { getOr404, requireManagerSession } from "@/lib/manager-page";
import { cn } from "@/lib/utils";

export default async function PartnerPage({ params }: { params: Promise<{ partnerId: string }> }) {
  await requireManagerSession();
  const { partnerId } = await params;
  const base = `/api/partners/${encodeURIComponent(partnerId)}`;
  const [{ partner }, timeline] = await Promise.all([
    getOr404<{ partner: PartnerDetail }>(base), getOr404<FunderTimelineData>(`${base}/timeline`),
  ]);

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
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/partners/${partner.id}/report`} className={buttonVariants({ variant: "outline" })}>
              <FileText aria-hidden="true" />
              Partner report
            </Link>
            <FormDrawerButton
              buttonLabel="Edit partner"
              title="Edit partner details"
              variant="outline"
              description="Update organisation name or primary contact details."
            >
              <PartnerForm partnerId={partner.id} values={partner} />
            </FormDrawerButton>
            <FormDrawerButton
              buttonLabel="Add grant"
              title="Add a grant"
              description="Record sanctioned grant amount, currency, and agreement period."
            >
              <GrantForm partnerId={partner.id} />
            </FormDrawerButton>
          </div>
        }
      />

      <nav aria-label="Funder sections" className="flex flex-wrap gap-2">
        <Link href="#funder-timeline" className={buttonVariants({ variant: "outline", size: "sm" })}>Timeline</Link>
        <Link href="#funder-grants" className={buttonVariants({ variant: "outline", size: "sm" })}>Grants</Link>
        <Link href="#funder-projects" className={buttonVariants({ variant: "outline", size: "sm" })}>Projects</Link>
      </nav>
      <FunderTimeline data={timeline} partnerId={partner.id} />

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

      <Card id="funder-grants" className="scroll-mt-4 overflow-hidden">
        <CardHeader>
          <CardTitle>Grants</CardTitle>
          <CardDescription>Open a grant to allocate funds to projects or edit dates and amounts.</CardDescription>
        </CardHeader>
        {partner.grants.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={Landmark}
              title="No grants yet"
              description="Add a grant to record funds committed by this partner."
              action={
                <FormDrawerButton
                  buttonLabel="Add grant"
                  title="Add a grant"
                  variant="outline"
                  description="Record sanctioned grant amount, currency, and agreement period."
                >
                  <GrantForm partnerId={partner.id} />
                </FormDrawerButton>
              }
            />
          </CardContent>
        ) : (
          <>
            <CardContent className="sm:hidden">
              <ul className="space-y-3">
                {partner.grants.map((grant) => (
                  <li key={grant.id} className="space-y-2 rounded-xl border border-slate-200 p-3">
                    <Link href={`/grants/${grant.id}`} className="font-semibold text-indigo-700 underline">{grant.title}</Link>
                    <p className="text-sm text-slate-600"><Money currency={grant.currency} value={grant.totalAmount} /> committed · <RemainingMoney currency={grant.currency} value={grant.remaining} /> left</p>
                  </li>
                ))}
              </ul>
            </CardContent>
            <div className="hidden sm:block">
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
            </div>
            <div className="h-2" />
          </>
        )}
      </Card>

      <Card id="funder-projects" className="scroll-mt-4 overflow-hidden">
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
          <CardContent>
            <ul className="grid gap-3 md:grid-cols-2">
              {partner.projects.map((project, index) => (
                <li key={project.projectId ?? `hidden-${index}`} className="space-y-2 rounded-xl border border-slate-200 p-3">
                  {project.projectId ? (
                    <>
                      <Link href={`/projects/${project.projectId}`} className="block font-medium text-slate-900 hover:text-indigo-700">{project.label}</Link>
                      <Link href={`/projects/${project.projectId}?tab=reports`} className="text-sm text-indigo-700 underline">Project reports <span className="sr-only">for {project.label}</span></Link>
                    </>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-slate-600"><Lock className="size-4 shrink-0" aria-hidden="true" />{project.label}</p>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        )}
      </Card>
    </>
  );
}
