import { BarChart3 } from "lucide-react";
import type { DonorIndicator } from "@nirman/shared";
import { CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IndicatorChart } from "./indicator-chart";
import { IndicatorProgress } from "./indicator-progress";
import { DonorPanel } from "./portal-ui";
import { percentOfTarget } from "./presentation";

export function IndicatorsPanel({ indicators }: { indicators: DonorIndicator[] }) {
  const rows = indicators.flatMap((indicator) => {
    const percent = percentOfTarget(indicator);
    return percent === null ? [] : [{ name: indicator.name, percent }];
  });

  return (
    <DonorPanel id="progress" title="Approved KPI performance">
      <CardContent className="space-y-4 px-4 sm:px-5">
        {indicators.length === 0 ? (
          <EmptyState icon={BarChart3} title="No indicators to display" />
        ) : (
          <>
            <IndicatorChart rows={rows} />
            <ul className="divide-y divide-[#ecebe4]">
              {indicators.map((indicator) => (
                <li key={indicator.id} className="py-3 last:pb-0">
                  <IndicatorProgress indicator={indicator} />
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </DonorPanel>
  );
}
