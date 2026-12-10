import { formatAmount, formatDate, type ProjectMoney } from "@nirman/shared";
import { Money } from "@/components/partners/money";
import { ArrowDownToLine, ArrowUpFromLine, Wallet } from "lucide-react";
import { Meter } from "@/components/charts/figures";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SplitLayout } from "@/components/ui/split-layout";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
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
  const money = await apiGet<ProjectMoney>(`/api/projects/${encodeURIComponent(projectId)}/money`);
  const c = money.currency;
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
                <p className="text-sm text-ink-3">Link a grant to this project before recording receipts.</p>
              ) : (
                <ReceiptForm projectId={projectId} grants={money.grantOptions} />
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
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} />
            </CardContent>
          </Card>
        ) : null}
      </>
    ) : null;

  const allocatedTotal = money.grants.reduce((sum, g) => sum + Number(g.allocated), 0);
  const receivedTotal = Number(money.received);
  const spentTotal = Number(money.spent);
  const receivedPct = allocatedTotal > 0 ? Math.round((receivedTotal / allocatedTotal) * 100) : 0;
  const spentPct = receivedTotal > 0 ? Math.round((spentTotal / receivedTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Received"
          value={`${c} ${formatAmount(money.received)}`}
          icon={ArrowDownToLine}
          tone="indigo"
          footer={allocatedTotal > 0 ? <Meter percent={receivedPct} /> : undefined}
          hint={allocatedTotal > 0 ? `${receivedPct}% of allocated funds received` : undefined}
        />
        <StatCard
          label="Spent"
          value={`${c} ${formatAmount(money.spent)}`}
          icon={ArrowUpFromLine}
          tone={spentTotal > receivedTotal ? "red" : "slate"}
          footer={receivedTotal > 0 ? <Meter percent={spentPct} color={spentTotal > receivedTotal ? "var(--bad)" : "var(--brand)"} /> : undefined}
          hint={receivedTotal > 0 ? `${spentPct}% of received cash utilized` : undefined}
        />
        <StatCard label="Balance (received minus spent)" value={`${c} ${formatAmount(money.balance)}`} icon={Wallet} tone="slate" />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>By grant</CardTitle>
          <CardDescription>What each grant committed and how much of it has arrived.</CardDescription>
        </CardHeader>
        {money.grants.length === 0 ? (
          <CardContent>
            <p className="text-sm text-ink-3">No grant funds this project yet.</p>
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
                    <TD className="font-medium text-ink">{grant.partnerName}: {grant.title}</TD>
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

      <SplitLayout aside={aside} jumpLabel="Record money received or spent">
      <Card>
        <CardHeader><CardTitle>Funds received</CardTitle><CardDescription>Money that has arrived from donors, newest first.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {money.receipts.length === 0 ? <p className="text-sm text-ink-3">No receipts recorded yet.</p> : (
            <ul className="divide-y divide-line">
              {money.receipts.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.reversedById ? "text-ink-3 line-through" : "font-medium text-ink"}>
                      <Money currency={c} value={row.amount} />
                    </p>
                    <p className="text-ink-2">
                      {row.reversesId ? "Reversal (cancels an earlier receipt)" : `${row.grantTitle} · ${row.reference ?? "No reference"}`}
                    </p>
                    <p className="text-xs text-ink-3">
                      {formatDate(row.receivedOn)} · recorded by {row.recordedByName}
                      {row.reversedById ? " · Cancelled" : ""}
                    </p>
                  </div>
                  {canReceive && !row.reversesId && !row.reversedById ? <CorrectEntry projectId={projectId} money={money} receipt={row} /> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Spending</CardTitle><CardDescription>Corrections add a new entry; the original stays visible.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {money.expenses.length === 0 ? <p className="text-sm text-ink-3">No spending recorded yet.</p> : (
            <ul className="divide-y divide-line">
              {money.expenses.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.supersededById ? "text-ink-3 line-through" : "font-medium text-ink"}>
                      <Money currency={c} value={row.amount} /> · {row.category}
                    </p>
                    <p className="break-words text-ink-2">
                      {row.description}
                      {row.milestoneTitle ? ` (${row.milestoneTitle})` : ""}
                    </p>
                    <p className="text-xs text-ink-3">
                      {formatDate(row.spentOn)} · recorded by {row.recordedByName}
                      {row.supersedesId ? " · Correction" : ""}
                      {row.supersededById ? " · Replaced by a correction" : ""}
                    </p>
                  </div>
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
