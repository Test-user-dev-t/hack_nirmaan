import { TrendingDown } from "lucide-react";
import { KPI_AGGREGATION_LABELS, type KpiProgress } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";

function barTone(kpi: KpiProgress): string {
  const planned = kpi.planned === null || kpi.planned === undefined ? null : Number(kpi.planned);
  if (planned !== null && Number(kpi.achieved) < planned) return "bg-nirmaan-yellow";
  return "bg-indigo-600";
}

/** One bar per KPI, against that KPI's own target. The numbers are always written out. */
export function KpiBars({ kpis }: { kpis: KpiProgress[] }) {
  if (kpis.length === 0) return <p className="text-sm text-slate-500">No KPIs yet.</p>;
  return (
    <ul className="space-y-4">
      {kpis.map((kpi) => {
        const width = Math.min(100, Math.max(0, kpi.percentOfTarget ?? 0));
        const behind = barTone(kpi) === "bg-nirmaan-yellow";
        return (
          <li key={kpi.kpiId} className="space-y-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium text-slate-800">{kpi.name}</span>
              <span className="tabular-nums text-slate-600">
                <span className="font-semibold text-slate-900">{kpi.achieved}</span> of {kpi.target ?? "no target"} {kpi.unit}
                {kpi.percentOfTarget === null ? "" : ` (${kpi.percentOfTarget}%)`}
              </span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div className={`motion-bar h-full rounded-full ${barTone(kpi)}`} style={{ width: `${width}%` }} />
            </div>
            <p className="text-xs text-slate-500">
              {KPI_AGGREGATION_LABELS[kpi.aggregation]}
              {kpi.planned ? ` · planned by now: ${kpi.planned}` : ""}
            </p>
            {behind ? (
              <Badge variant="warning">
                <TrendingDown aria-hidden="true" />
                Behind plan
              </Badge>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
