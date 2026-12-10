import Link from "next/link";
import { AlertTriangle, CalendarRange, CheckCircle2, FileText, FolderKanban, Landmark, Lock, Wallet } from "lucide-react";
import {
  FUND_ORIGIN_LABELS,
  financialYearLabel,
  financialYearStart,
  formatAmount,
  formatDate,
  type GrantDetail,
} from "@nirman/shared";
import { GrantInstalmentsPanel, UtilisationCertificatePanel } from "@/components/partners/grant-instalments-panel";
import { Money, formatRemainingAmount } from "@/components/partners/money";
import { FundingForm, GrantForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { getOr404, requireManagerSession } from "@/lib/manager-page";

export default async function GrantPage({ params }: { params: Promise<{ grantId: string }> }) {
  const { user } = await requireManagerSession();
  const { grantId } = await params;
  const { grant } = await getOr404<{ grant: GrantDetail }>(`/api/grants/${encodeURIComponent(grantId)}`);
  const receiptProjects = grant.funding.flatMap((row) => row.projectId ? [{ id: row.projectId, label: row.label }] : []);
  const remainingAmount = Number(grant.remaining);
  const isOverAllocated = remainingAmount < 0;
  const hasRemaining = remainingAmount > 0;
  const canDownloadCertificate = user.role === "admin" ||
    (grant.funding.length > 0 && grant.funding.every((project) => project.projectId !== null));
  const currentYear = financialYearStart(new Date().toISOString());
  const firstYear = Math.min(financialYearStart(grant.startDate), currentYear);
  const lastYear = grant.endDate ? Math.max(financialYearStart(grant.endDate), currentYear) : currentYear;
  const financialYears = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => financialYearLabel(lastYear - index));

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Partners", href: "/partners" },
          { label: grant.partnerName, href: `/partners/${grant.partnerId}` },
          { label: grant.title },
        ]}
        title={grant.title}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isOverAllocated ? "danger" : hasRemaining ? "info" : "success"}>
              {isOverAllocated ? (
                <AlertTriangle aria-hidden="true" />
              ) : hasRemaining ? (
                <Landmark aria-hidden="true" />
              ) : (
                <CheckCircle2 aria-hidden="true" />
              )}
              {isOverAllocated ? "Over-allocated" : hasRemaining ? "Funds available" : "Fully allocated"}
            </Badge>
            <Badge variant={grant.fundOrigin === "FCRA" ? "default" : "outline"}>
              {FUND_ORIGIN_LABELS[grant.fundOrigin]}
            </Badge>
          </div>
        }
        description={
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarRange className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {formatDate(grant.startDate)} to {grant.endDate ? formatDate(grant.endDate) : "open"}
            </span>
            {grant.agreementRef ? (
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Agreement ref: {grant.agreementRef}
              </span>
            ) : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FormDrawerButton
              buttonLabel="Edit grant"
              title="Grant details"
              variant="outline"
              description="Update grant title, agreement reference, sanctioned amount, or dates."
            >
              <GrantForm grant={grant} />
            </FormDrawerButton>
            {grant.linkableProjects.length > 0 ? (
              <FormDrawerButton
                buttonLabel="Allocate to project"
                title="Link a project or change its amount"
                description="Select a project and enter its total sanctioned allocation from this grant."
              >
                <FundingForm grantId={grant.id} projects={grant.linkableProjects} />
              </FormDrawerButton>
            ) : null}
          </div>
        }
      />

      <section aria-label="Grant allocation summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          label="Total grant"
          value={`${grant.currency} ${formatAmount(grant.totalAmount)}`}
          icon={Landmark}
          tone="indigo"
        />
        <StatCard
          label="Allocated"
          value={`${grant.currency} ${formatAmount(grant.allocated)}`}
          icon={FolderKanban}
          tone="slate"
          hint={`${grant.funding.length} linked project${grant.funding.length === 1 ? "" : "s"}`}
        />
        <StatCard
          label="Remaining"
          value={formatRemainingAmount(grant.currency, grant.remaining)}
          icon={Wallet}
          tone={isOverAllocated ? "red" : hasRemaining ? "emerald" : "slate"}
        />
      </section>

      {grant.restriction || grant.onBehalfOf || grant.unitCost || grant.allowedCategories.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Grant conditions & unit economics</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {grant.restriction ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Earmark / restriction</dt>
                  <dd className="mt-1 text-slate-900">{grant.restriction}</dd>
                </div>
              ) : null}
              {grant.onBehalfOf ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">On behalf of (donor)</dt>
                  <dd className="mt-1 text-slate-900">{grant.onBehalfOf}</dd>
                </div>
              ) : null}
              {grant.unitCost ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Unit cost sponsorship</dt>
                  <dd className="mt-1 font-medium text-slate-900 tabular-nums">
                    {grant.currency} {formatAmount(grant.unitCost)} / {grant.unitLabel ?? "unit"}
                    {grant.unitsFunded ? ` (${grant.unitsFunded} funded)` : ""}
                  </dd>
                </div>
              ) : null}
              {grant.allowedCategories.length > 0 ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Allowed spend categories</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {grant.allowedCategories.map((c) => (
                      <Badge key={c} variant="outline">{c}</Badge>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      ) : null}

      <section id="instalments" aria-label="Grant instalments" className="scroll-mt-4">
        <GrantInstalmentsPanel grantId={grant.id} projects={receiptProjects} />
      </section>
      {canDownloadCertificate ? (
        <UtilisationCertificatePanel grantId={grant.id} financialYears={financialYears} defaultYear={financialYearLabel(currentYear)} />
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader
          actions={
            grant.linkableProjects.length > 0 ? (
              <FormDrawerButton
                buttonLabel="Allocate"
                title="Link a project or change its amount"
                variant="outline"
                size="sm"
                description="Select a project and enter its total sanctioned allocation from this grant."
              >
                <FundingForm grantId={grant.id} projects={grant.linkableProjects} />
              </FormDrawerButton>
            ) : undefined
          }
        >
          <CardTitle>Projects funded by this grant</CardTitle>
          <CardDescription>Sanctioned amounts allocated from this grant per project.</CardDescription>
        </CardHeader>
        {grant.funding.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={FolderKanban}
              title="No project is linked yet"
              description="Allocate part or all of this grant to a project to track utilization."
              action={
                grant.linkableProjects.length > 0 ? (
                  <FormDrawerButton
                    buttonLabel="Allocate to project"
                    title="Link a project or change its amount"
                    variant="outline"
                  >
                    <FundingForm grantId={grant.id} projects={grant.linkableProjects} />
                  </FormDrawerButton>
                ) : undefined
              }
            />
          </CardContent>
        ) : (
          <CardContent>
            <ul className="grid gap-3 lg:grid-cols-2">
              {grant.funding.map((row, index) => (
                <li key={row.projectId ?? `hidden-${index}`} className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-3">
                  {row.projectId ? <Link href={`/projects/${row.projectId}`} className="font-semibold text-indigo-700 underline">{row.label}</Link>
                    : <p className="flex items-center gap-1.5 text-slate-600"><Lock className="size-4 shrink-0" aria-hidden="true" />{row.label}</p>}
                  <p className="text-sm text-slate-600"><Money currency={grant.currency} value={row.amount} /> allocated</p>
                  {row.projectId ? <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                    <Link href={`/projects/${row.projectId}?tab=funds`} className="text-indigo-700 underline">Record a receipt <span className="sr-only">for {row.label}</span></Link>
                    <Link href={`/projects/${row.projectId}?tab=reports`} className="text-indigo-700 underline">Project reports <span className="sr-only">for {row.label}</span></Link>
                  </div> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        )}
      </Card>
    </>
  );
}
