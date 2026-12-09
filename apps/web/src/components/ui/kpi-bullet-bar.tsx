import { Info, TrendingDown } from "lucide-react";
import { KPI_AGGREGATION_LABELS, type KpiProgress } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * 4-Number KPI Bullet Bar:
 * 1) Solid bar = verified & approved progress (report-eligible)
 * 2) Optional amber overlay = pending / awaiting review (never counted in reports)
 * 3) Tick mark = expected by now (planned)
 * 4) Full track = final commitment target
 */
export function KpiBulletBar({
  kpis,
  pendingByKpiId,
}: {
  kpis: KpiProgress[];
  pendingByKpiId?: Record<string, string>;
}) {
  if (kpis.length === 0) return <p className="text-sm text-slate-500">No KPIs configured yet.</p>;

  return (
    <ul className="space-y-4">
      {kpis.map((kpi) => {
        const target = kpi.target ? Number(kpi.target) : 0;
        const achieved = Number(kpi.achieved);
        const pendingVal = pendingByKpiId?.[kpi.kpiId] ? Number(pendingByKpiId[kpi.kpiId]) : 0;
        const planned = kpi.planned ? Number(kpi.planned) : null;
        const behind = planned !== null && achieved < planned;
        const approvedWidth = Math.min(100, Math.max(0, kpi.percentOfTarget ?? 0));
        const pendingPct =
          target > 0 && pendingVal > achieved
            ? Math.min(100, Math.max(approvedWidth, (pendingVal / target) * 100))
            : approvedWidth;
        const plannedPct =
          planned !== null && target > 0 ? Math.min(100, Math.max(0, (planned / target) * 100)) : null;

        return (
          <li key={kpi.kpiId} className="space-y-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-slate-900">{kpi.name}</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`How ${kpi.name} is calculated`}
                    >
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {KPI_AGGREGATION_LABELS[kpi.aggregation]} · Only approved updates count toward this figure.
                  </TooltipContent>
                </Tooltip>
              </div>
              <span className="tabular-nums text-slate-600">
                <span className="font-semibold text-slate-900">{kpi.achieved}</span> of {kpi.target ?? "no target"} {kpi.unit}
                {kpi.percentOfTarget === null ? "" : ` (${kpi.percentOfTarget}%)`}
              </span>
            </div>

            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              {pendingPct > approvedWidth ? (
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-amber-300/80"
                  style={{ width: `${pendingPct}%` }}
                />
              ) : null}
              <div
                className={`motion-bar relative h-full rounded-full ${behind ? "bg-amber-600" : "bg-indigo-600"}`}
                style={{ width: `${approvedWidth}%` }}
              />
              {plannedPct !== null ? (
                <span
                  className="absolute inset-y-0 w-0.5 bg-slate-800/80"
                  style={{ left: `${plannedPct}%` }}
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {KPI_AGGREGATION_LABELS[kpi.aggregation]}
                {kpi.planned ? ` · planned by now: ${kpi.planned}` : ""}
                {pendingVal > achieved ? ` · ${pendingByKpiId?.[kpi.kpiId]} submitted (pending review)` : ""}
              </span>
              {behind ? (
                <Badge variant="warning">
                  <TrendingDown aria-hidden="true" />
                  Behind plan
                </Badge>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
