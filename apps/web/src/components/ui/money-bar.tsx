import { formatInr } from "@/lib/format";

/**
 * Dual-denominator CSR funding utilization bar:
 * clearly states both % of received funds and % of sanctioned budget without confusing the two.
 */
export function MoneyComparisonBar({
  allocated,
  received,
  spent,
  currency = "INR",
}: {
  allocated: string | number;
  received: string | number;
  spent: string | number;
  currency?: string;
}) {
  const san = Number(allocated);
  const rec = Number(received);
  const exp = Number(spent);
  const base = Math.max(san, rec, exp, 1);
  const recPctOfSan = san > 0 ? Math.min(100, Math.round((rec / san) * 100)) : 0;
  const expPctOfRec = rec > 0 ? Math.round((exp / rec) * 100) : null;
  const expPctOfSan = san > 0 ? Math.round((exp / san) * 100) : null;
  const unspentReceived = Math.max(0, rec - exp);

  return (
    <div className="space-y-3">
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-indigo-200"
          style={{ width: `${Math.min(100, (rec / base) * 100)}%` }}
        />
        <div
          className="motion-bar relative h-full rounded-full bg-indigo-600"
          style={{ width: `${Math.min(100, (exp / base) * 100)}%` }}
        />
      </div>
      <dl className="grid gap-3 text-xs sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
          <dt className="text-slate-500">Sanctioned budget</dt>
          <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">{formatInr(san, currency)}</dd>
          <dd className="mt-0.5 text-slate-500 tabular-nums">{recPctOfSan}% arrived</dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
          <dt className="text-slate-500">Funds received</dt>
          <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">{formatInr(rec, currency)}</dd>
          <dd className="mt-0.5 text-slate-500 tabular-nums">{formatInr(unspentReceived, currency)} unspent in hand</dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
          <dt className="text-slate-500">Reported spending</dt>
          <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">{formatInr(exp, currency)}</dd>
          <dd className="mt-0.5 text-slate-500 tabular-nums">
            {expPctOfRec === null ? "—" : `${expPctOfRec}% of received`}
            {expPctOfSan === null ? "" : ` · ${expPctOfSan}% of sanctioned`}
          </dd>
        </div>
      </dl>
    </div>
  );
}
