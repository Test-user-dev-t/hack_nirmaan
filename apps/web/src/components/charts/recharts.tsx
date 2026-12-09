"use client";

import { Cell, Line, LineChart, Pie, PieChart, YAxis } from "recharts";

export interface SparkPoint { label: string; value: number }

export function Sparkline({ series, name }: { series: SparkPoint[]; name: string }) {
  if (series.length < 2) return null;

  return (
    <figure role="img" aria-label={`${name}. ${series.map(({ label, value }) => `${label} ${value}`).join(", ")}`} className="h-7 max-w-full overflow-hidden">
      <div inert aria-hidden="true">
        <LineChart
          width={106}
          height={28}
          data={series}
          margin={{ top: 3, right: 3, bottom: 3, left: 3 }}
          accessibilityLayer={false}
        >
          <YAxis hide domain={[0, Math.max(1, ...series.map(({ value }) => value))]} />
          <Line type="linear" dataKey="value" stroke="var(--dashboard-chart-2, currentColor)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </div>
    </figure>
  );
}

export interface DistributionPoint { label: string; value: number; tone: number }

export function Donut({ total, groups, name }: { total: number; groups: DistributionPoint[]; name: string }) {
  return (
    <figure
      role="img"
      aria-label={`${name}. ${total} total. ${groups.map(({ label, value }) => `${label} ${value}`).join(", ")}`}
      className="relative grid size-28 shrink-0 place-items-center"
    >
      <div inert aria-hidden="true">
        <PieChart width={112} height={112} accessibilityLayer={false} margin={{ top: 0, bottom: 0, right: 0, left: 0 }}>
          <Pie data={groups.filter(({ value }) => value > 0)} dataKey="value" nameKey="label" innerRadius={42} outerRadius={55} startAngle={90} endAngle={-270} stroke="var(--dashboard-card)" strokeWidth={1} isAnimationActive={false}>
            {groups.filter(({ value }) => value > 0).map(({ label, tone }) => (
              <Cell key={label} fill={`var(--dashboard-chart-${tone + 1}, currentColor)`} />
            ))}
          </Pie>
        </PieChart>
      </div>
      <span aria-hidden="true" className="pointer-events-none absolute text-2xl font-semibold tabular-nums">{total}</span>
    </figure>
  );
}
