import { KPI_AGGREGATION_LABELS, type KpiProgress } from "@nirman/shared";

/** One bar per KPI, against that KPI's own target. The numbers are always written out. */
export function KpiBars({ kpis }: { kpis: KpiProgress[] }) {
  if (kpis.length === 0) return <p className="text-sm text-slate-600">No KPIs yet.</p>;
  return (
    <ul className="space-y-3">
      {kpis.map((kpi) => {
        const width = Math.min(100, Math.max(0, kpi.percentOfTarget ?? 0));
        return (
          <li key={kpi.kpiId} className="space-y-1 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{kpi.name}</span>
              <span>
                {kpi.achieved} of {kpi.target ?? "no target"} {kpi.unit}
                {kpi.percentOfTarget === null ? "" : ` (${kpi.percentOfTarget}%)`}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-2 rounded-full bg-indigo-600" style={{ width: `${width}%` }} />
            </div>
            <p className="text-xs text-slate-500">
              {KPI_AGGREGATION_LABELS[kpi.aggregation]}
              {kpi.planned ? ` · planned by now: ${kpi.planned}` : ""}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
