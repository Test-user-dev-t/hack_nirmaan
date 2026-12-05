import { formatDate, type ProjectMoney } from "@nirman/shared";
import { Money } from "@/components/partners/money";
import { ArrowDownToLine, ArrowUpFromLine, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SplitLayout } from "@/components/ui/split-layout";
import { apiGet } from "@/lib/api-server";
import { CorrectEntry, ExpenseForm, ReceiptForm } from "./money-forms";

function Total({ label, currency, value, icon: Icon, tone }: { label: string; currency: string; value: string; icon: typeof Wallet; tone: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`} aria-hidden="true"><Icon className="h-[18px] w-[18px]" /></span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"><Money currency={currency} value={value} /></p>
    </div>
  );
}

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
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} />
            </CardContent>
          </Card>
        ) : null}
      </>
    ) : null;

  return (
    <div className="space-y-6">
      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        <Total label="Received" currency={c} value={money.received} icon={ArrowDownToLine} tone="bg-emerald-50 text-emerald-600" />
        <Total label="Spent" currency={c} value={money.spent} icon={ArrowUpFromLine} tone="bg-amber-50 text-amber-600" />
        <Total label="Balance (received minus spent)" currency={c} value={money.balance} icon={Wallet} tone="bg-indigo-50 text-indigo-600" />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>By grant</CardTitle>
          <CardDescription>What each grant committed and how much of it has arrived.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0">
          {money.grants.length === 0 ? (
            <p className="px-5 text-sm text-slate-500">No grant funds this project yet.</p>
          ) : (
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="border-y border-slate-200 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="py-2.5 pl-5 font-medium">Grant</th>
                  <th scope="col" className="py-2 text-right font-medium">Allocated</th>
                  <th scope="col" className="py-2 text-right font-medium">Received</th>
                  <th scope="col" className="py-2.5 pr-5 text-right font-medium">Not yet received</th>
                </tr>
              </thead>
              <tbody>
                {money.grants.map((grant) => (
                  <tr key={grant.grantId} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="py-3 pl-5 font-medium text-slate-900">{grant.partnerName}: {grant.title}</th>
                    <td className="py-3 text-right tabular-nums"><Money currency={c} value={grant.allocated} /></td>
                    <td className="py-3 text-right tabular-nums"><Money currency={c} value={grant.received} /></td>
                    <td className="py-3 pr-5 text-right tabular-nums"><Money currency={c} value={grant.notYetReceived} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <SplitLayout aside={aside}>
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
