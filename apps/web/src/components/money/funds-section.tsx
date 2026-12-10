import { FUND_ORIGIN_LABELS, formatAmount, formatDate, type ExpenseRow, type ProjectMoney } from "@nirman/shared";
import { Money } from "@/components/partners/money";
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Clock, FileWarning, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { MoneyComparisonBar } from "@/components/ui/money-bar";
import { StatCard } from "@/components/ui/stat-card";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { apiGet } from "@/lib/api-server";
import { ExpenseCheckControls } from "./expense-check-controls";
import { CorrectEntry, ExpenseForm, ReceiptForm } from "./money-forms";

export async function FundsSection({
  projectId,
  canReceive,
  canSpend,
  canCheckExpense = false,
}: {
  projectId: string;
  canReceive: boolean;
  canSpend: boolean;
  canCheckExpense?: boolean;
}) {
  const money = await apiGet<Omit<ProjectMoney, "expenses"> & { expenses: (ExpenseRow & { hasBill: boolean })[] }>(`/api/projects/${encodeURIComponent(projectId)}/money`);
  const c = money.currency;
  const totalAllocated = money.grants.reduce((sum, g) => sum + Number(g.allocated), 0);

  return (
    <div className="space-y-6">
      {canReceive || canSpend ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canReceive ? (
            <FormDrawerButton
              buttonLabel="Record receipt"
              title="Record funds received"
              variant="outline"
              description="Append a new grant tranche received into the project ledger."
            >
              {money.grantOptions.length === 0 ? (
                <p className="text-sm text-slate-500">Link a grant to this project before recording receipts.</p>
              ) : (
                <ReceiptForm projectId={projectId} grants={money.grantOptions} />
              )}
            </FormDrawerButton>
          ) : null}
          {canSpend ? (
            <FormDrawerButton
              buttonLabel="Record expense"
              title="Record project expense"
              description="Enter the expense and attach its receipt or bill for checking."
            >
              <ExpenseForm projectId={projectId} milestones={money.milestoneOptions} categories={money.expenseCategories} />
            </FormDrawerButton>
          ) : null}
        </div>
      ) : null}

      <section aria-label="Totals" className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Received" value={`${c} ${formatAmount(money.received)}`} icon={ArrowDownToLine} tone="emerald" />
        <StatCard label="Recorded spending" value={`${c} ${formatAmount(money.spent)}`} icon={ArrowUpFromLine} tone="amber" />
        <StatCard label="Balance (received minus recorded spending)" value={`${c} ${formatAmount(money.balance)}`} icon={Wallet} tone="indigo" />
      </section>

      <Card>
        <CardHeader><CardTitle>Spending</CardTitle><CardDescription>Corrections add a new entry; the original stays visible.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {money.expenses.length === 0 ? <p className="text-sm text-slate-500">No spending recorded yet.</p> : (
            <ul className="space-y-3">
              {money.expenses.map((row) => (
                <li key={row.id} id={`expense-${row.id}`} className="scroll-mt-24 space-y-3 rounded-lg border border-stone-200 p-3 text-sm target:border-blue-700">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={row.supersededById ? "text-slate-500 line-through" : "font-medium"}>
                        <Money currency={c} value={row.amount} /> · {row.category}
                      </p>
                      {!row.supersededById && Number(row.amount) === 0 ? <Badge variant="secondary">Cancelled</Badge> : null}
                      {!row.supersededById && Number(row.amount) !== 0 ? (
                        row.check?.decision === "VERIFIED" ? (
                          <Badge variant="success">
                            <CheckCircle2 aria-hidden="true" /> Bill verified
                          </Badge>
                        ) : row.check?.decision === "QUERIED" ? (
                          <Badge variant="danger">
                            <FileWarning aria-hidden="true" /> Finance asked for changes
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <Clock aria-hidden="true" /> Waiting for bill check
                          </Badge>
                        )
                      ) : null}
                    </div>
                    <p className="break-words text-slate-600">
                      {row.description}
                      {row.milestoneTitle ? ` (${row.milestoneTitle})` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(row.spentOn)} · recorded by {row.recordedByName}
                      {row.supersedesId ? " · Correction" : ""}
                      {row.supersededById ? " · Replaced by a correction" : ""}
                    </p>
                    {row.check ? (
                      <p className="text-xs text-slate-600">
                        Bill check by {row.check.checkedByName} on {formatDate(row.check.checkedAt)}
                        {row.check.note ? `: “${row.check.note}”` : ""}
                      </p>
                    ) : null}
                  </div>
                  {row.hasBill ? (
                    <a href={`/api/projects/${projectId}/money/expenses/${row.id}/bill`} target="_blank" rel="noreferrer"
                      className="inline-flex min-h-11 items-center font-medium text-blue-700 underline">
                      Open bill (new tab)
                    </a>
                  ) : <p className="text-slate-600">No bill attached</p>}
                  <div className="flex flex-col items-start gap-2">
                    {canSpend && !row.supersededById ? <CorrectEntry projectId={projectId} money={money} expense={row} /> : null}
                    {canCheckExpense && !row.supersededById && Number(row.amount) !== 0 ? (
                      <ExpenseCheckControls
                        projectId={projectId}
                        expenseId={row.id}
                        hasDecision={Boolean(row.check)}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {totalAllocated > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Grant utilization vs. received funds</CardTitle>
            <CardDescription>
              Reported spending is measured separately against received tranches and total sanctioned allocation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MoneyComparisonBar
              allocated={totalAllocated}
              received={money.received}
              spent={money.spent}
              currency={c}
            />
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
            <ul className="space-y-2 px-5 pb-4 sm:hidden">
              {money.grants.map((grant) => (
                <li key={grant.grantId} className="space-y-2 rounded-lg border border-stone-200 p-3">
                  <p className="font-medium">{grant.partnerName} · {grant.title}</p>
                  <Badge variant="outline">{FUND_ORIGIN_LABELS[grant.fundOrigin]}</Badge>
                  <dl className="space-y-1 text-sm text-slate-700">
                    <div className="flex justify-between gap-2"><dt>Allocated</dt><dd><Money currency={c} value={grant.allocated} /></dd></div>
                    <div className="flex justify-between gap-2"><dt>Received</dt><dd><Money currency={c} value={grant.received} /></dd></div>
                    <div className="flex justify-between gap-2"><dt>Not yet received</dt><dd><Money currency={c} value={grant.notYetReceived} /></dd></div>
                  </dl>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block"><Table caption="Funds by grant">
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
                    <TD className="font-medium text-slate-900">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{grant.partnerName}: {grant.title}</span>
                        <Badge variant={grant.fundOrigin === "FCRA" ? "default" : "outline"}>
                          {FUND_ORIGIN_LABELS[grant.fundOrigin]}
                        </Badge>
                      </div>
                    </TD>
                    <TD className={numeric}><Money currency={c} value={grant.allocated} /></TD>
                    <TD className={numeric}><Money currency={c} value={grant.received} /></TD>
                    <TD className={numeric}><Money currency={c} value={grant.notYetReceived} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table></div>
            <div className="h-2" />
          </>
        )}
      </Card>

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


    </div>
  );
}
