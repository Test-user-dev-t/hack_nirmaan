import Link from "next/link";
import { formatDate, type GrantInstalments, type ProjectMoney } from "@nirman/shared";
import { formatCurrencyTotals, moneyLabel, Money } from "@/components/partners/money";
import { ArrowDownToLine, ArrowUpFromLine, CalendarClock, Landmark, Wallet } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SplitLayout } from "@/components/ui/split-layout";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { handleAccessError } from "@/lib/access";
import { InstalmentBadge } from "./instalment-schedule";
import { CorrectEntry, ExpenseForm, ReceiptForm } from "./money-forms";

export async function FundsSection({
  projectId,
  canReceive,
  canSpend,
}: {
  projectId: string;
  canReceive: boolean;
  canSpend: boolean;
}) {
  const money = await apiGet<ProjectMoney>(`/api/projects/${encodeURIComponent(projectId)}/money`).catch(handleAccessError);
  const c = money.currency;
  const scheduleResults = canReceive ? await Promise.allSettled(money.grants.map((grant) => (
    apiGet<GrantInstalments>(`/api/grants/${encodeURIComponent(grant.grantId)}/instalments`)
  ))) : [];
  const schedules = scheduleResults.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const trancheNames = new Map(schedules.flatMap((schedule) => schedule.instalments.map((row) => [row.id, row.label] as const)));
  const aside =
    canReceive || canSpend ? (
      <>
        {canReceive ? (
          <Card>
            <CardHeader>
              <CardTitle>Record funds received</CardTitle>
            </CardHeader>
            <CardContent>
              {money.grantOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Link a grant to this project before recording receipts.</p>
              ) : (
                <ReceiptForm projectId={projectId} grants={money.grantOptions} schedules={schedules} />
              )}
            </CardContent>
          </Card>
        ) : null}
        {canSpend ? (
          <Card>
            <CardHeader>
              <CardTitle>Record spending</CardTitle>
            </CardHeader>
            <CardContent>
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} categories={money.expenseCategories} />
            </CardContent>
          </Card>
        ) : null}
      </>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Financial progress</h2>
          <p className="text-sm text-muted-foreground">Track funds received from CSR partners and spending reported for the project.</p>
        </div>
        {canReceive ? <Link href={`/grants/expenses?projectId=${encodeURIComponent(projectId)}`} className={buttonVariants({ variant: "outline" })}>Expense checks</Link> : null}
      </div>
      <section aria-label="Financial totals" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Sanctioned budget" value={formatCurrencyTotals(money.grants.map(({ allocated }) => ({ currency: c, amount: allocated })), "—")} icon={Landmark} tone="slate" />
        <StatCard label="Funds received" value={moneyLabel(c, money.received)} icon={ArrowDownToLine} tone="emerald" />
        <StatCard label="Reported spend" value={moneyLabel(c, money.spent)} icon={ArrowUpFromLine} tone="amber" />
        <StatCard label="Unspent received" value={moneyLabel(c, money.balance)} icon={Wallet} tone="indigo" />
        <StatCard label="Not yet received" value={formatCurrencyTotals(money.grants.map(({ notYetReceived }) => ({ currency: c, amount: notYetReceived })), "—")} icon={CalendarClock} tone="slate" />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>By grant</CardTitle>
          <CardDescription>What each grant committed and how much of it has arrived.</CardDescription>
        </CardHeader>
        {money.grants.length === 0 ? (
          <CardContent>
            <p className="text-sm text-muted-foreground">No grant funds this project yet.</p>
          </CardContent>
        ) : (
          <>
            <Table caption="Funds by grant">
              <THead>
                <tr>
                  <TH>Grant</TH>
                  <TH className={numeric}>Allocated</TH>
                  <TH className={numeric}>Received</TH>
                  <TH className={numeric}>Not yet received</TH>
                </tr>
              </THead>
              <TBody>
                {money.grants.map((grant) => (
                  <TR key={grant.grantId}>
                    <TD className="font-medium text-foreground">{grant.partnerName} · {canReceive ? (
                      <Link href={`/grants/${grant.grantId}#instalments`} className="text-success underline">{grant.title}</Link>
                    ) : grant.title}</TD>
                    <TD className={numeric}><Money currency={c} value={grant.allocated} /></TD>
                    <TD className={numeric}><Money currency={c} value={grant.received} /></TD>
                    <TD className={numeric}><Money currency={c} value={grant.notYetReceived} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <div className="h-2" />
          </>
        )}
      </Card>

      {canReceive && money.grants.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Funding tranche schedule</CardTitle>
            <CardDescription>Scheduled payments and receipts across each linked grant.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {scheduleResults.some((result) => result.status === "rejected") ? <Alert variant="warning" role="status">Some grant schedules could not be loaded.</Alert> : null}
            {schedules.map((schedule) => (
              <div key={schedule.grantId}>
                <h3 className="font-medium"><Link href={`/grants/${schedule.grantId}#instalments`} className="text-success underline">{schedule.grantTitle}</Link></h3>
                {schedule.instalments.length ? (
                  <ul className="divide-y divide-border">
                    {schedule.instalments.map((row) => (
                      <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                        <span>{row.label}<span className="block text-xs text-muted-foreground">{formatDate(row.dueOn)} · <Money currency={schedule.currency} value={row.amount} /></span></span>
                        <InstalmentBadge status={row.status} />
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">No instalments scheduled.</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <SplitLayout aside={aside} jumpLabel="Record money received or spent">
      <Card>
        <CardHeader><CardTitle>Funds received</CardTitle><CardDescription>Money that has arrived from donors, newest first.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {money.receipts.length === 0 ? <p className="text-sm text-muted-foreground">No receipts recorded yet.</p> : (
            <ul className="divide-y divide-border">
              {money.receipts.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.reversedById ? "text-muted-foreground line-through" : "font-medium"}>
                      <Money currency={c} value={row.amount} />
                    </p>
                    <p className="text-muted-foreground">
                      {row.reversesId ? "Reversal (cancels an earlier receipt)" : `${row.grantTitle} · ${row.reference ?? "No reference"}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(row.receivedOn)} · recorded by {row.recordedByName}
                      {row.reversedById ? " · Cancelled" : ""}
                      {row.instalmentId ? ` · ${trancheNames.get(row.instalmentId) ?? "Linked tranche"}` : ""}
                    </p>
                  </div>
                  {canReceive && !row.reversesId && !row.reversedById ? <CorrectEntry projectId={projectId} money={money} schedules={schedules} receipt={row} /> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Reported spending</CardTitle><CardDescription>Corrections add a new entry; the original stays visible.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {money.expenses.length === 0 ? <p className="text-sm text-muted-foreground">No spending recorded yet.</p> : (
            <ul className="divide-y divide-border">
              {money.expenses.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.supersededById ? "text-muted-foreground line-through" : "font-medium"}>
                      <Money currency={c} value={row.amount} /> · {row.category}
                    </p>
                    <p className="break-words text-muted-foreground">
                      {row.description}
                      {row.milestoneTitle ? ` (${row.milestoneTitle})` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(row.spentOn)} · recorded by {row.recordedByName}
                      {row.supersedesId ? " · Correction" : ""}
                      {row.supersededById ? " · Replaced by a correction" : ""}
                    </p>
                  </div>
                  {row.check ? (
                    <div className="w-full space-y-1">
                      <Badge variant={row.check.decision === "VERIFIED" ? "success" : "warning"}>{row.check.decision === "VERIFIED" ? "Verified" : "Queried"}</Badge>
                      {row.check.note ? <p className="whitespace-pre-wrap break-words text-xs">{row.check.note}</p> : null}
                      <p className="text-xs text-muted-foreground">{row.check.checkedByName} · {formatDate(row.check.checkedAt)}</p>
                    </div>
                  ) : !row.supersededById && Number(row.amount) !== 0 ? <Badge variant="secondary">Unchecked</Badge> : null}
                  {canSpend && !row.supersededById ? <CorrectEntry projectId={projectId} money={money} expense={row} /> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      </SplitLayout>
    </div>
  );
}
