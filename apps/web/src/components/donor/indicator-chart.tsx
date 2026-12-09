"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

export interface IndicatorChartRow {
  name: string;
  percent: number;
}

export function IndicatorChart({ rows }: { rows: IndicatorChartRow[] }) {
  if (rows.length === 0) return null;
  const min = Math.min(0, ...rows.map((row) => row.percent));
  const max = Math.max(100, ...rows.map((row) => row.percent));

  return (
    <figure className="min-w-0 space-y-2 rounded-lg border border-border bg-background p-3 sm:p-4">
      <figcaption className="text-xs font-medium text-muted-foreground">
        Share of each indicator’s target · dashed line marks 100%
      </figcaption>
      {/* The indicator list below presents the same data in text. */}
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={42 + rows.length * 38} minWidth={0}>
          <BarChart data={rows} layout="vertical" margin={{ top: 6, right: 18, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis
              type="number"
              domain={[Math.floor(min / 25) * 25, Math.ceil(max / 25) * 25]}
              tickCount={5}
              tickFormatter={(value: number) => `${value}%`}
              stroke="var(--muted-foreground)"
              fontSize={11}
            />
            <YAxis
              type="category"
              dataKey="name"
              tickFormatter={(name: string) => name.length > 17 ? `${name.slice(0, 16).trimEnd()}…` : name}
              width={96}
              stroke="var(--muted-foreground)"
              fontSize={11}
            />
            <Bar dataKey="percent" fill="var(--chart-1)" radius={3} maxBarSize={16} isAnimationActive={false} />
            <ReferenceLine x={100} stroke="var(--foreground)" strokeDasharray="4 3" strokeWidth={2} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
