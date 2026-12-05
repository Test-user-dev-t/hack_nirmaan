import { formatAmount } from "@nirman/shared";

export function Money({ currency, value }: { currency: string; value: string }) {
  return (
    <span className="tabular-nums">
      {currency} {formatAmount(value)}
    </span>
  );
}
