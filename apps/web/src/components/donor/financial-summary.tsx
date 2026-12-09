import { Info } from "lucide-react";
import type { DonorMoney } from "@nirman/shared";
import { CardContent } from "@/components/ui/card";
import { DonorPanel } from "./portal-ui";
import { formatDonorMoney, progressWidth } from "./presentation";

export function FinancialSummary({ money }: { money: DonorMoney }) {
  const rows = [
    { label: "Sanctioned", amount: money.allocated, color: "bg-chart-1" },
    { label: "Received", amount: money.received, color: "bg-chart-2" },
    { label: "Spent", amount: money.spent, color: "bg-chart-4" },
  ];
  const max = Math.max(0, ...rows.map(({ amount }) => Number(amount)));

  return (
    <DonorPanel id="financials" title="Financial progress">
      <CardContent className="space-y-4 px-4 sm:px-5">
        <dl className="space-y-3">
          {rows.map(({ label, amount, color }) => (
            <div key={label} className="space-y-2 rounded-lg border border-border bg-background p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
                <dd className="break-all text-lg font-semibold text-primary tabular-nums">
                  {formatDonorMoney(amount, money.currency)}
                </dd>
              </div>
              <div className="h-1.5 rounded-full bg-muted" aria-hidden="true">
                <div className={`h-full rounded-full ${color}`} style={{ width: progressWidth(max ? (Number(amount) / max) * 100 : 0) }} />
              </div>
            </div>
          ))}
        </dl>
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          Sanctioned and received amounts cover your funding. Spending covers the whole project.
        </p>
      </CardContent>
    </DonorPanel>
  );
}
