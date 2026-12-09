import { Info } from "lucide-react";
import type { DonorMoney } from "@nirman/shared";
import { CardContent } from "@/components/ui/card";
import { DonorPanel } from "./portal-ui";
import { formatDonorMoney, progressWidth } from "./presentation";

export function FinancialSummary({ money }: { money: DonorMoney }) {
  const rows = [
    { label: "Sanctioned", amount: money.allocated, color: "bg-[#1b4d3e]" },
    { label: "Received", amount: money.received, color: "bg-[#126967]" },
    { label: "Spent", amount: money.spent, color: "bg-[#6e7671]" },
  ];
  const max = Math.max(0, ...rows.map(({ amount }) => Number(amount)));

  return (
    <DonorPanel id="financials" title="Financial progress">
      <CardContent className="space-y-4 px-4 sm:px-5">
        <dl className="space-y-3">
          {rows.map(({ label, amount, color }) => (
            <div key={label} className="relative flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg border border-outline-variant bg-surface p-3 pb-7">
              <dt className="text-sm font-medium text-on-surface-variant">{label}</dt>
              <dd className="break-all text-lg font-semibold text-on-surface tabular-nums">
                {formatDonorMoney(amount, money.currency)}
                <span className="absolute inset-x-3 bottom-3 block h-1.5 rounded-full bg-surface-container" aria-hidden="true">
                  <span className={`block h-full rounded-full ${color}`} style={{ width: progressWidth(max ? (Number(amount) / max) * 100 : 0) }} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="flex items-start gap-2 text-xs leading-relaxed text-[#4a524d]">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          Sanctioned and received amounts cover your funding. Spending covers the whole project.
        </p>
      </CardContent>
    </DonorPanel>
  );
}
