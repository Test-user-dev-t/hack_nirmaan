"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { KpiProgress } from "@nirman/shared";

const SERIES = "#4f46e5";
const INK = "#475569";

interface Row {
  name: string;
  percent: number;
  label: string;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">{row.name}</p>
      <p className="text-slate-700">{row.label}</p>
    </div>
  );
}

/**
 * Achieved as a share of each KPI's own target (KPIs have different units, so raw numbers
 * cannot share one axis). The 100% line is the target. A table with the same numbers follows.
 */
export function KpiChart({ kpis }: { kpis: KpiProgress[] }) {
  const rows: Row[] = kpis
    .filter((kpi) => kpi.percentOfTarget !== null)
    .map((kpi) => ({
      name: kpi.name,
      percent: kpi.percentOfTarget ?? 0,
      label: `${kpi.achieved} of ${kpi.target} ${kpi.unit} (${kpi.percentOfTarget}%)`,
    }));
  if (rows.length === 0) return null;
  const max = Math.max(100, ...rows.map((row) => row.percent));

  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-medium text-slate-800">Achieved against target, per KPI</figcaption>
      <div aria-hidden="true" style={{ height: 72 + rows.length * 44 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24, top: 24, bottom: 8 }} barCategoryGap={10}>
            <CartesianGrid horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" domain={[0, Math.ceil(max / 25) * 25]} tickFormatter={(v: number) => `${v}%`} stroke={INK} fontSize={12} />
            <YAxis type="category" dataKey="name" width={150} stroke={INK} fontSize={12} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f1f5f9" }} />
            <ReferenceLine x={100} stroke="#334155" strokeDasharray="4 3" label={{ value: "Target", position: "top", fill: INK, fontSize: 12 }} />
            <Bar dataKey="percent" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">Achieved against target, per KPI</caption>
        <thead className="text-xs text-slate-500">
          <tr>
            <th scope="col" className="py-1 font-medium">KPI</th>
            <th scope="col" className="py-1 font-medium">Achieved</th>
            <th scope="col" className="py-1 font-medium">Target</th>
            <th scope="col" className="py-1 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody>
          {kpis.map((kpi) => (
            <tr key={kpi.kpiId} className="border-t border-slate-200">
              <th scope="row" className="py-1 font-normal">{kpi.name}</th>
              <td className="py-1">{kpi.achieved} {kpi.unit}</td>
              <td className="py-1">{kpi.target ?? "Not set"}</td>
              <td className="py-1 text-right">{kpi.percentOfTarget === null ? "–" : `${kpi.percentOfTarget}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
