import { formatAmount, formatDate, type ProjectMoney } from "@nirman/shared";
import { Money } from "@/components/partners/money";
import { ArrowDownToLine, ArrowUpFromLine, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
                <p className="text-sm text-slate-500">Link a grant to this project before recording receipts.</p>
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
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} activities={money.activityOptions} />
            </CardContent>
          </Card>
        ) : null}
      </>
    ) : null;

  return (
    <div className="space-y-6">
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Received" value={`${c} ${formatAmount(money.received)}`} icon={ArrowDownToLine} tone="emerald" />
        <StatCard label="Spent" value={`${c} ${formatAmount(money.spent)}`} icon={ArrowUpFromLine} tone="amber" />
        <StatCard label="Balance (received minus spent)" value={`${c} ${formatAmount(money.balance)}`} icon={Wallet} tone="indigo" />
      </section>
      {money.lineItemBudgets.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Line-item budgets</CardTitle>
            <CardDescription>Recorded expenses are compared with each activity&rsquo;s planned budget.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {money.lineItemBudgets.map((line) => (
              <div key={line.activityId} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="font-medium">{line.activityTitle}</p>
                  <p className="text-xs text-slate-500">{line.milestoneTitle}</p>
                </div>
                <div className="flex items-center gap-3 text-sm tabular-nums">
                  <span>Spent {c} {formatAmount(line.actual)}{line.planned ? ` / ${c} ${formatAmount(line.planned)}` : ""}</span>
                  <Badge variant={line.alert === "over_budget" ? "danger" : line.alert === "near_limit" ? "warning" : line.alert === "unbudgeted" ? "outline" : "success"}>
                    {line.alert === "over_budget" ? "Over budget" : line.alert === "near_limit" ? "Near limit" : line.alert === "unbudgeted" ? "No budget" : "Within budget"}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>By grant</CardTitle>
          <CardDescription>What each grant committed and how much of it has arrived.</CardDescription>
        </CardHeader>
        {money.grants.length === 0 ? (
          <CardContent>
            <p className="text-sm text-slate-500">No grant funds this project yet.</p>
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
                    <TD className="font-medium text-slate-900">{grant.partnerName}: {grant.title}</TD>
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
          {money.receipts.length === 0 ? <p className="text-sm text-slate-500">No receipts recorded yet.</p> : (
            <ul className="divide-y divide-slate-200">
              {money.receipts.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.reversedById ? "text-slate-500 line-through" : "font-medium"}>
                      <Money currency={c} value={row.amount} />
                    </p>
                    <p className="text-slate-600">
                      {row.reversesId ? "Reversal (cancels an earlier receipt)" : `${row.grantTitle} · ${row.reference ?? "No reference"}`}
                    </p>
                    <p className="text-xs text-slate-500">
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
          {money.expenses.length === 0 ? <p className="text-sm text-slate-500">No spending recorded yet.</p> : (
            <ul className="divide-y divide-slate-200">
              {money.expenses.map((row) => (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className={row.supersededById ? "text-slate-500 line-through" : "font-medium"}>
                      <Money currency={c} value={row.amount} /> · {row.category}
                    </p>
                    <p className="break-words text-slate-600">
                      {row.description}
                      {row.milestoneTitle ? ` (${row.milestoneTitle})` : ""}
                      {row.activityTitle ? ` · ${row.activityTitle}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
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
