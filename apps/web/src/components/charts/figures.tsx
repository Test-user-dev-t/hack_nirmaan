import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/*
 * Small figures drawn in HTML and SVG: a meter, a progress ring and a segmented bar. Every one
 * has its number written beside it or inside it, so nothing depends on reading the picture.
 */

/** A track in a light step of the fill's own colour. */
function track(color: string): CSSProperties {
  return { backgroundColor: `color-mix(in oklab, ${color} 16%, transparent)` };
}

/** One ratio against its limit. The fill colour carries the meaning; the number is written beside it. */
export function Meter({ percent, color = "var(--brand)", className, size = "md" }: { percent: number; color?: string; className?: string; size?: "sm" | "md" }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className={cn("w-full overflow-hidden rounded-full", size === "sm" ? "h-1.5" : "h-2", className)} style={track(color)} aria-hidden="true">
      <div className="motion-bar h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  );
}

/** A ring that fills to a percentage, with the percentage in the middle. */
export function ProgressRing({
  percent,
  size = 40,
  stroke = 4,
  color = "var(--brand)",
  label,
}: {
  percent: number | null;
  size?: number;
  stroke?: number;
  color?: string;
  /** Read by screen readers, e.g. "Students reached: 64% of target". */
  label: string;
}) {
  const r = (size - stroke) / 2;
  const value = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const text = percent === null ? "–" : percent >= 999 ? "999+" : `${Math.round(percent)}`;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: `color-mix(in oklab, ${color} 16%, transparent)` }} />
        {percent !== null ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - value}
            className="motion-ring"
            style={{ stroke: color }}
          />
        ) : null}
      </svg>
      <span className={cn("figures absolute font-semibold text-ink", size >= 56 ? "text-sm" : "text-[10px]")} aria-hidden="true">
        {text}
        {percent !== null && size >= 56 ? <span className="text-[10px] font-medium text-ink-3">%</span> : null}
      </span>
    </span>
  );
}

export interface Segment {
  key: string;
  label: string;
  value: number;
  /** A CSS colour, normally a token such as var(--ok). */
  color: string;
}

/**
 * One whole split into its parts. "tall" prints each share inside its block where it fits;
 * "thin" is a quiet strip for tiles and rows, with the figures written beside it.
 */
export function SegmentedBar({ segments, variant = "thin", label }: { segments: Segment[]; variant?: "thin" | "tall"; label: string }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const parts = segments.filter((s) => s.value > 0);
  const description = `${label}: ${parts.map((s) => `${s.label} ${s.value}`).join(", ")}`;
  if (total === 0) return <div className={cn("w-full rounded-full bg-surface-3", variant === "tall" ? "h-7" : "h-2")} role="img" aria-label={`${label}: none`} />;
  return (
    <div className={cn("motion-bar flex w-full gap-[2px]", variant === "tall" ? "h-7" : "h-2")} role="img" aria-label={description}>
      {parts.map((s) => {
        const share = (s.value / total) * 100;
        return (
          <div
            key={s.key}
            title={`${s.label}: ${s.value} (${Math.round(share)}%)`}
            className={cn("flex min-w-[3px] items-center overflow-visible", variant === "tall" ? "rounded" : "rounded-full")}
            style={{ width: `${share}%`, backgroundColor: s.color }}
          >
            {variant === "tall" && share >= 9 ? (
              <span className="figures px-2 text-xs font-semibold text-[#0d0f14]" aria-hidden="true">
                {Math.round(share)}%
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
