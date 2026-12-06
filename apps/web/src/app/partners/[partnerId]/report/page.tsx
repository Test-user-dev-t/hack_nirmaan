import Link from "next/link";
import { ArrowUpRight, FolderKanban, HandCoins, Landmark, Wallet } from "lucide-react";
import {
  formatDate,
  type DashboardSummary,
  type KpiProgress,
  type PartnerDetail,
  type ProjectHealthRow,
  type ProjectMoney,
} from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { KpiBars } from "@/components/dashboard/kpi-bars";
import { AppShell } from "@/components/layout/app-shell";
import { Money, formatCurrencyTotals } from "@/components/partners/money";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PrintButton } from "@/components/ui/print-button";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { getOr404, requireManagerSession } from "@/lib/manager-page";

export const metadata = { title: "Partner report" };

interface ProjectReport {
  projectId: string;
  label: string;
  health: ProjectHealthRow | null;
  money: ProjectMoney | null;
  kpis: KpiProgress[];
}

/** One funded project's figures. A project this person cannot open is listed without figures. */
async function loadProject(projectId: string, label: string, health: ProjectHealthRow | null): Promise<ProjectReport> {
  const path = `/api/projects/${encodeURIComponent(projectId)}/money`;
  const [money, kpis] = await Promise.all([
    apiGet<ProjectMoney>(path).catch(() => null),
    apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(projectId)}/kpis`)
      .then((r) => r.kpis)
      .catch(() => []),
  ]);
  return { projectId, label, health, money, kpis };
}

/**
 * A printable report for one CSR partner: what they committed, what has arrived, and for every
 * project they fund the money, status and approved progress. Uses approved data only.
 */
export default async function PartnerReportPage({ params }: { params: Promise<{ partnerId: string }> }) {
  const { user } = await requireManagerSession();
  const { partnerId } = await params;
  const [{ partner }, summary] = await Promise.all([
    getOr404<{ partner: PartnerDetail }>(`/api/partners/${encodeURIComponent(partnerId)}`),
    apiGet<DashboardSummary>("/api/dashboard/summary"),
  ]);
  const healthById = new Map(summary.projects.map((p) => [p.id, p]));
  const grantIds = new Set(partner.grants.map((g) => g.id));
  const funded = partner.projects.filter((p): p is { projectId: string; label: string } => p.projectId !== null);
  const projects = await Promise.all(funded.map((p) => loadProject(p.projectId, p.label, healthById.get(p.projectId) ?? null)));

  // Money from this partner's grants only, project by project.
  const grantRows = projects.flatMap((p) =>
    (p.money?.grants ?? []).filter((g) => grantIds.has(g.grantId)).map((g) => ({ ...g, currency: p.money!.currency }))
  );
  const committed = formatCurrencyTotals(partner.grants.map((g) => ({ currency: g.currency, amount: g.totalAmount })));
  const allocated = formatCurrencyTotals(partner.grants.map((g) => ({ currency: g.currency, amount: g.allocated })));
  const received = formatCurrencyTotals(grantRows.map((g) => ({ currency: g.currency, amount: g.received })), "Nothing yet");

  return (
    <AppShell user={user} width="wide">
      <PageHeader
        crumbs={[{ label: "Partners", href: "/partners" }, { label: partner.name, href: `/partners/${partner.id}` }, { label: "Report" }]}
        title={`Report for ${partner.name}`}
        description={`Figures as of ${formatDate(summary.today)}. Progress counts approved updates only.`}
        actions={<PrintButton />}
      />

      <section aria-label="Totals for this partner" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Committed" value={committed} icon={Landmark} tone="indigo" hint={`${partner.grantCount} ${partner.grantCount === 1 ? "grant" : "grants"}`} />
        <StatCard label="Allocated to projects" value={allocated} icon={FolderKanban} tone="slate" />
        <StatCard label="Received so far" value={received} icon={HandCoins} tone="emerald" />
        <StatCard label="Projects funded" value={funded.length} icon={Wallet} tone="slate" />
      </section>

      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="No projects funded yet" description="Link this partner's grants to projects to see them here." />
      ) : (
        projects.map((project) => (
          <Card key={project.projectId} className="print:break-inside-avoid">
            <CardHeader actions={project.health ? <HealthChip status={project.health.status} /> : null}>
              <CardTitle>
                <Link href={`/projects/${project.projectId}`} className="inline-flex items-center gap-1 hover:text-indigo-700">
                  {project.label}
                  <ArrowUpRight className="h-4 w-4 print:hidden" aria-hidden="true" />
                </Link>
              </CardTitle>
              <CardDescription>
                {project.health?.latestSubmissionAt
                  ? `Latest update ${formatDate(project.health.latestSubmissionAt)}.`
                  : "No progress update yet."}
                {project.health && project.health.reasons.length > 0 ? ` ${project.health.reasons[0]}.` : ""}
              </CardDescription>
            </CardHeader>
            {project.money ? (
              <>
                <Table caption={`Funding for ${project.label} from ${partner.name}`}>
                  <THead>
                    <tr>
                      <TH>Grant</TH>
                      <TH className={numeric}>Allocated</TH>
                      <TH className={numeric}>Received</TH>
                      <TH className={`${numeric} hidden sm:table-cell`}>Not yet received</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {project.money.grants
                      .filter((g) => grantIds.has(g.grantId))
                      .map((g) => (
                        <TR key={g.grantId}>
                          <TD className="font-medium text-slate-900">{g.title}</TD>
                          <TD className={numeric}><Money currency={project.money!.currency} value={g.allocated} /></TD>
                          <TD className={numeric}><Money currency={project.money!.currency} value={g.received} /></TD>
                          <TD className={`${numeric} hidden sm:table-cell`}><Money currency={project.money!.currency} value={g.notYetReceived} /></TD>
                        </TR>
                      ))}
                  </TBody>
                </Table>
                <CardContent className="grid gap-6 pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                  <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-1">
                    {[
                      ["Received (all funders)", project.money.received],
                      ["Spent", project.money.spent],
                      ["Balance", project.money.balance],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-slate-50 p-3">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-1 font-semibold text-slate-900"><Money currency={project.money!.currency} value={value!} /></dd>
                      </div>
                    ))}
                  </dl>
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">Progress against targets</h3>
                    <KpiBars kpis={project.kpis} />
                  </div>
                </CardContent>
              </>
            ) : (
              <CardContent className="pt-0 text-sm text-slate-500">You are not a member of this project, so its figures are not shown.</CardContent>
            )}
          </Card>
        ))
      )}

      <p className="text-xs text-slate-500">
        Spending is recorded per project across all funders. Progress figures come from approved updates only; photos appear in
        donor reports only with consent.
      </p>
    </AppShell>
  );
}
