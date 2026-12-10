import { DONOR_AGGREGATION_TEXT, KPI_TYPES, KPI_TYPE_LABELS, formatAmount, formatDate } from "@nirman/shared";
import type { PortalIndicator } from "./types";

export function VerifiedIndicators({ indicators, details = false }: {
  indicators: PortalIndicator[];
  details?: boolean;
}) {
  if (!indicators.length) return <p className="text-sm text-slate-600">No indicators have been set for this project.</p>;

  return (
    <div className="space-y-4">
      {KPI_TYPES.map((type) => {
        const group = indicators.filter((indicator) => indicator.type === type);
        if (!group.length) return null;
        return (
          <div key={type} className="space-y-2">
            <p className="text-sm font-semibold text-slate-700">{KPI_TYPE_LABELS[type]}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {group.map((indicator) => (
                <li key={indicator.id} className="min-w-0 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]">
                  <p className="font-medium text-slate-900">{indicator.name}</p>
                  <p className="tabular-nums text-slate-700">
                    {indicator.provenance.verifiedOn ? (
                      <><strong className="text-slate-900">{formatAmount(indicator.achieved)}</strong> {indicator.unit} verified</>
                    ) : "No verified results yet"}
                    {indicator.target !== null ? ` · Target ${formatAmount(indicator.target)} ${indicator.unit}` : " · No target set"}
                  </p>
                  {indicator.percentOfTarget !== null && indicator.provenance.verifiedOn ? (
                    <>
                      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${Math.max(0, Math.min(indicator.percentOfTarget, 100))}%` }} />
                      </div>
                      <p className="text-xs text-slate-600">{indicator.percentOfTarget}% of target</p>
                    </>
                  ) : null}
                  {details ? (
                    <p className="text-xs text-slate-600">
                      {DONOR_AGGREGATION_TEXT[indicator.aggregation]}
                      {indicator.provenance.verifiedOn ? ` · Verified ${formatDate(indicator.provenance.verifiedOn)}` : ""}
                      {indicator.planned !== null ? ` · Planned to date ${formatAmount(indicator.planned)} ${indicator.unit}` : ""}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
