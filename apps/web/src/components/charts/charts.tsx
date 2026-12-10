"use client";

import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "./use-reduced-motion";

/*
 * The two chart forms the dashboard uses, drawn with Recharts and coloured only through theme
 * tokens, so light and dark each get their own validated colours. Thin bars (24 px at most),
 * hairline grid, rounded data ends, values at the bar tips, and a tooltip on hover and focus.
 */

const AXIS_TICK = { fill: "var(--ink-3)", fontSize: 12 };

function count(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n.toLocaleString("en-IN") : "";
}

interface TipItem {
  name: string;
  value: number;
  color: string;
}

function TooltipBox({ title, items, unit }: { title: string; items: TipItem[]; unit: string }) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  return (
    <div className="min-w-40 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="mb-1 font-medium text-ink">{title}</p>
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span className="flex-1 text-ink-3">{item.name}</span>
            <span className="figures font-medium text-ink">{item.value.toLocaleString("en-IN")}</span>
          </li>
        ))}
      </ul>
      {items.length > 1 ? (
        <p className="mt-1 border-t border-line pt-1 text-xs text-ink-3">
          {total.toLocaleString("en-IN")} {unit} in all
        </p>
      ) : null}
    </div>
  );
}

export interface ColumnDatum {
  label: string;
  value: number;
  color: string;
  /** Longer wording for the tooltip. */
  detail?: string;
}

/** Columns for an ordered set of groups (bands of progress, age of last update). */
export function ColumnChart({ data, unit, height = 240, label }: { data: ColumnDatum[]; unit: string; height?: number; label: string }) {
  const reduced = useReducedMotion();
  return (
    <div style={{ height }} role="img" aria-label={`${label}: ${data.map((d) => `${d.detail ?? d.label} ${d.value}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 22, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--line-strong)" }} tick={AXIS_TICK} interval={0} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={({ active, payload }) => {
              const datum = active ? (payload?.[0]?.payload as ColumnDatum | undefined) : undefined;
              if (!datum) return null;
              return <TooltipBox title={datum.detail ?? datum.label} items={[{ name: unit, value: datum.value, color: datum.color }]} unit={unit} />;
            }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={!reduced} animationDuration={700}>
            {data.map((d) => (
              <Cell key={d.label} fill={d.color} />
            ))}
            <LabelList dataKey="value" position="top" offset={8} fill="var(--ink-2)" fontSize={12} fontWeight={600} formatter={count} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface StackSeries {
  key: string;
  label: string;
  color: string;
}

export type StackRow = { name: string; href?: string } & Record<string, number | string | undefined>;

/** Horizontal stacked bars, one row per name (a partner, a programme), split by status. */
export function StackedBars({ rows, series, unit, label }: { rows: StackRow[]; series: StackSeries[]; unit: string; label: string }) {
  const reduced = useReducedMotion();
  const router = useRouter();
  const height = rows.length * 34 + 36;
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} stroke="var(--line)" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <YAxis
            type="category"
            dataKey="name"
            width={132}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(name: string) => (name.length > 18 ? `${name.slice(0, 17)}…` : name)}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={({ active, payload, label: name }) => {
              if (!active || !payload?.length) return null;
              const items = series
                .map((s) => ({ name: s.label, value: Number((payload[0]?.payload as StackRow)[s.key] ?? 0), color: s.color }))
                .filter((i) => i.value > 0);
              return <TooltipBox title={String(name)} items={items} unit={unit} />;
            }}
          />
          {series.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stackId="stack"
              fill={s.color}
              stroke="var(--surface)"
              strokeWidth={2}
              maxBarSize={20}
              isAnimationActive={!reduced}
              animationDuration={700}
              className="cursor-pointer"
              onClick={(entry: { payload?: StackRow }) => {
                const href = entry.payload?.href;
                if (href) router.push(href);
              }}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
