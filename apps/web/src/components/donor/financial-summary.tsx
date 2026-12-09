import { Info } from "lucide-react";
import type { DonorMoney } from "@nirman/shared";
import { CardContent } from "@/components/ui/card";
import { DonorPanel } from "./portal-ui";
import { formatDonorMoney, progressWidth } from "./presentation";

export function FinancialSummary({ money }: { money: DonorMoney }) {
  const rows = [
    { label: "Sanctioned", amount: money.allocated, color: "bg-[#002f60]" },
    { label: "Received", amount: money.received, color: "bg-[#003c7a]" },
    { label: "Spent", amount: money.spent, color: "bg-[#526884]" },
  ];
  const max = Math.max(0, ...rows.map(({ amount }) => Number(amount)));

  return (
    <DonorPanel id="financials" title="Financial progress">
      <CardContent className="space-y-4 px-4 sm:px-5">
        <div className="space-y-3">
          {rows.map(({ label, amount, color }) => (
            <div key={label} className="space-y-2 rounded-lg border border-[#cad7e5] bg-[#f5f8fc] p-3">
              <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-sm font-medium text-[#415c7c]">{label}</dt>
                <dd className="break-all text-lg font-semibold text-[#003c7a] tabular-nums">
                  {formatDonorMoney(amount, money.currency)}
                </dd>
              </dl>
              <div className="h-1.5 rounded-full bg-[#dfe9f4]" aria-hidden="true">
                <div className={`h-full rounded-full ${color}`} style={{ width: progressWidth(max ? (Number(amount) / max) * 100 : 0) }} />
              </div>
            </div>
          ))}
        </div>
        <p className="flex items-start gap-2 text-xs leading-relaxed text-[#415c7c]">
          <Info className="size-4 shrink-0" aria-hidden="true" />
          Sanctioned and received amounts cover your funding. Spending covers the whole project.
        </p>
      </CardContent>
    </DonorPanel>
  );
}
