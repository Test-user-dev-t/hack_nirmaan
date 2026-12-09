"use client";

import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { KpiProgress } from "@nirman/shared";

const SERIES = "var(--color-primary)";
const INK = "var(--color-on-surface-variant)";

interface Row {
  name: string;
  percent: number;
  label: string;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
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
      {/* The chart is visual; the table exposes the same data to keyboard and screen-reader users. */}
      <div aria-hidden="true" style={{ height: 72 + rows.length * 44 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24, top: 24, bottom: 8 }} barCategoryGap={10} accessibilityLayer={false}>
            <CartesianGrid horizontal={false} stroke="var(--color-outline-variant)" />
            <XAxis type="number" domain={[0, Math.ceil(max / 25) * 25]} tickFormatter={(v: number) => `${v}%`} stroke={INK} fontSize={12} />
            <YAxis type="category" dataKey="name" width={120} stroke={INK} fontSize={11} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--color-surface-container-low)" }} isAnimationActive={false} />
            <ReferenceLine x={100} stroke={INK} strokeDasharray="4 3" label={{ value: "Target", position: "top", fill: INK, fontSize: 12 }} />
            <Bar dataKey="percent" fill={SERIES} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Table caption="Achieved against target, per KPI" className="tabular-nums">
        <THead>
          <tr>
            <TH>KPI</TH>
            <TH className={numeric}>Achieved</TH>
            <TH className={numeric}>Target</TH>
            <TH className={numeric}>Share</TH>
          </tr>
        </THead>
        <TBody>
          {kpis.map((kpi) => (
            <TR key={kpi.kpiId}>
              <TH scope="row" className="whitespace-normal text-sm normal-case tracking-normal text-on-surface">{kpi.name}</TH>
              <TD className={numeric}>{kpi.achieved} {kpi.unit}</TD>
              <TD className={numeric}>{kpi.target ?? "Not set"}</TD>
              <TD className={numeric}>{kpi.percentOfTarget === null ? "–" : `${kpi.percentOfTarget}%`}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </figure>
  );
}
