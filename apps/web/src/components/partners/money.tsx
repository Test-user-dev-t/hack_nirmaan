import { formatAmount } from "@nirman/shared";

export function Money({ currency, value }: { currency: string; value: string }) {
  return (
    <span className="tabular-nums">
      {currency} {formatAmount(value)}
    </span>
  );
}

/** Sum decimal string amounts grouped by currency using integer cents to avoid float drift. */
export function formatCurrencyTotals(rows: { currency: string; amount: string }[], empty = "None"): string {
  const byCurrency = new Map<string, number>();
  for (const row of rows) {
    const cents = Math.round(Number(row.amount) * 100);
    if (Number.isFinite(cents)) {
      byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + cents);
    }
  }
  if (byCurrency.size === 0) return empty;
  return [...byCurrency]
    .map(([currency, cents]) => `${currency} ${formatAmount((cents / 100).toFixed(2))}`)
    .join(" + ");
}
