import Link from "next/link";
import { AlertTriangle, CalendarRange, CheckCircle2, FileText, FolderKanban, Landmark, Lock, Plus, Wallet } from "lucide-react";
import { MANAGER_ROLES, hasRole, FUND_ORIGIN_LABELS, formatDate, type GrantDetail, type GrantInstalments } from "@nirman/shared";
import { InstalmentSchedule } from "@/components/money/instalment-schedule";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { Money, moneyLabel, formatRemainingAmount } from "@/components/partners/money";
import { FundingForm, GrantForm } from "@/components/partners/partner-forms";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { getOr404, requirePartnershipViewSession } from "@/lib/manager-page";
import { cn } from "@/lib/utils";

export default async function GrantPage({ params }: { params: Promise<{ grantId: string }> }) {
  const { user } = await requirePartnershipViewSession();
  const canManage = hasRole(user, MANAGER_ROLES);
  const { grantId } = await params;
  const base = `/api/grants/${encodeURIComponent(grantId)}`;
  const [{ grant }, schedule] = await Promise.all([
    getOr404<{ grant: GrantDetail }>(base),
    apiGet<GrantInstalments>(`${base}/instalments`).catch(handleAccessError),
  ]);
  const remainingAmount = Number(grant.remaining);
  const isOverAllocated = remainingAmount < 0;
  const hasRemaining = remainingAmount > 0;
  const canAllocate = canManage && grant.linkableProjects.length > 0;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "CSR partnerships", href: "/partners" },
          { label: grant.partnerName, href: `/partners/${grant.partnerId}` },
          { label: grant.title },
        ]}
        title={grant.title}
        meta={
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
        }
        description={
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarRange className="h-4 w-4 text-slate-400" aria-hidden="true" />
              {formatDate(grant.startDate)} to {grant.endDate ? formatDate(grant.endDate) : "open"}
            </span>
            <span>{FUND_ORIGIN_LABELS[grant.fundOrigin]}</span>
            {grant.agreementRef ? (
              <span className="inline-flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Agreement ref: {grant.agreementRef}
              </span>
            ) : null}
          </span>
        }
        actions={
          canAllocate ? (
            <a href="#link-project" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              Allocate to project
            </a>
          ) : undefined
        }
      />

      <section aria-label="Grant allocation summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          label="Sanctioned grant"
          value={moneyLabel(grant.currency, grant.totalAmount)}
          icon={Landmark}
          tone="indigo"
        />
        <StatCard
          label="Allocated"
          value={moneyLabel(grant.currency, grant.allocated)}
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

      <InstalmentSchedule schedule={schedule} canManage={canManage} />

      <Card className="overflow-hidden">
        <CardHeader
          actions={
            canAllocate ? (
              <a href="#link-project" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Plus aria-hidden="true" />
                Allocate
              </a>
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
              description={canAllocate ? "Allocate part or all of this grant to a project below." : undefined}
              action={
                canAllocate ? (
                  <a href="#link-project" className={buttonVariants({ variant: "outline" })}>
                    <Plus aria-hidden="true" />
                    Allocate to project
                  </a>
                ) : undefined
              }
            />
          </CardContent>
        ) : (
          <>
            <Table caption={`Projects funded by ${grant.title}`}>
              <THead>
                <tr>
                  <TH>Project</TH>
                  <TH className={numeric}>Allocated</TH>
                </tr>
              </THead>
              <TBody>
                {grant.funding.map((row, index) => (
                  <TR key={row.projectId ?? `hidden-${index}`}>
                    <TD>
                      {row.projectId ? (
                        <Link href={`/projects/${row.projectId}`} className="font-medium text-slate-900 hover:text-indigo-700">
                          {row.label}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {row.label}
                        </span>
                      )}
                    </TD>
                    <TD className={cn(numeric, "font-medium text-slate-900")}>
                      <Money currency={grant.currency} value={row.amount} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <div className="h-2" />
          </>
        )}
      </Card>

      {canManage && (grant.linkableProjects.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Link a project or change its amount</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={FolderKanban}
              title="No projects available to link"
              description="You are not a member of any project."
            />
          </CardContent>
        </Card>
      ) : (
        <FundingForm
          grantId={grant.id}
          projects={grant.linkableProjects}
          cardId="link-project"
          title="Link a project or change its amount"
          description="Select a project and enter its total sanctioned allocation from this grant."
        />
      ))}

      {canManage ? (
        <GrantForm
          grant={grant}
          title="Grant details"
          description="Update the grant title, agreement reference, sanctioned amount, or dates."
        />
      ) : null}
    </>
  );
}
