import { formatAmount } from "@nirman/shared";

export function moneyLabel(currency: string, value: string): string {
  return currency === "INR" ? `₹${formatAmount(value)}` : `${currency} ${formatAmount(value)}`;
}

export function Money({ currency, value }: { currency: string; value: string }) {
  return (
    <span className="tabular-nums">
      {moneyLabel(currency, value)}
    </span>
  );
}

/** Format a remaining/left amount, turning negative over-allocations into "over by ...". */
export function formatRemainingAmount(currency: string, value: string): string {
  if (Number(value) < 0) {
    return `over by ${moneyLabel(currency, value.slice(1))}`;
  }
  return moneyLabel(currency, value);
}

/** Remaining/left cell value, highlighted in red when over-allocated. */
export function RemainingMoney({ currency, value }: { currency: string; value: string }) {
  const over = Number(value) < 0;
  return (
    <span className={over ? "font-medium text-destructive tabular-nums" : "tabular-nums"}>
      {formatRemainingAmount(currency, value)}
    </span>
  );
}

function sumCentsByCurrency(rows: { currency: string; amount: string }[]): [string, number][] {
  const byCurrency = new Map<string, number>();
  for (const row of rows) {
    const cents = Math.round(Number(row.amount) * 100);
    if (Number.isFinite(cents)) {
      byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + cents);
    }
  }
  return [...byCurrency];
}

/** Sum decimal string amounts grouped by currency using integer cents to avoid float drift. */
export function formatCurrencyTotals(rows: { currency: string; amount: string }[], empty = "None"): string {
  const entries = sumCentsByCurrency(rows);
  if (entries.length === 0) return empty;
  return entries
    .map(([currency, cents]) => moneyLabel(currency, (cents / 100).toFixed(2)))
    .join(" + ");
}

/** Sum remaining/left amounts by currency, rendering negative balances as "over by ...". */
export function formatRemainingTotals(
  rows: { currency: string; amount: string }[],
  empty = "None"
): { label: string; isOverAllocated: boolean; hasRemaining: boolean } {
  const entries = sumCentsByCurrency(rows);
  if (entries.length === 0) {
    return { label: empty, isOverAllocated: false, hasRemaining: false };
  }
  const label = entries
    .map(([currency, cents]) => formatRemainingAmount(currency, (cents / 100).toFixed(2)))
    .join(" + ");
  return {
    label,
    isOverAllocated: entries.some(([, cents]) => cents < 0),
    hasRemaining: entries.some(([, cents]) => cents > 0),
  };
}
