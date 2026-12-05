import { formatDate, type ProjectMoney } from "@nirman/shared";
import { Money } from "@/components/partners/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { CorrectEntry, ExpenseForm, ReceiptForm } from "./money-forms";

function Total({ label, currency, value }: { label: string; currency: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-slate-600">{label}</p>
        <p className="text-xl font-semibold"><Money currency={currency} value={value} /></p>
      </CardContent>
    </Card>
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

  return (
    <div className="space-y-4">
      <section aria-label="Totals" className="grid gap-3 sm:grid-cols-3">
        <Total label="Received" currency={c} value={money.received} />
        <Total label="Spent" currency={c} value={money.spent} />
        <Total label="Balance (received minus spent)" currency={c} value={money.balance} />
      </section>

      <Card>
        <CardHeader><CardTitle>By grant</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {money.grants.length === 0 ? (
            <p className="text-sm text-slate-600">No grant funds this project yet.</p>
          ) : (
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th scope="col" className="py-2 font-medium">Grant</th>
                  <th scope="col" className="py-2 text-right font-medium">Allocated</th>
                  <th scope="col" className="py-2 text-right font-medium">Received</th>
                  <th scope="col" className="py-2 text-right font-medium">Not yet received</th>
                </tr>
              </thead>
              <tbody>
                {money.grants.map((grant) => (
                  <tr key={grant.grantId} className="border-t border-slate-200">
                    <th scope="row" className="py-2 font-normal">{grant.partnerName}: {grant.title}</th>
                    <td className="py-2 text-right"><Money currency={c} value={grant.allocated} /></td>
                    <td className="py-2 text-right"><Money currency={c} value={grant.received} /></td>
                    <td className="py-2 text-right"><Money currency={c} value={grant.notYetReceived} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Funds received</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {money.receipts.length === 0 ? <p className="text-sm text-slate-600">No receipts recorded.</p> : (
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
          {canReceive ? (
            money.grantOptions.length === 0 ? (
              <p className="text-sm text-slate-600">Link a grant to this project before recording receipts.</p>
            ) : (
              <div className="border-t border-slate-200 pt-4">
                <h3 className="mb-3 font-semibold">Record funds received</h3>
                <ReceiptForm projectId={projectId} grants={money.grantOptions} />
              </div>
            )
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Spending</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {money.expenses.length === 0 ? <p className="text-sm text-slate-600">No spending recorded.</p> : (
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
          {canSpend ? (
            <div className="border-t border-slate-200 pt-4">
              <h3 className="mb-3 font-semibold">Record spending</h3>
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
