import { TrendingDown, type LucideIcon } from "lucide-react";
import { formatAmount } from "@nirman/shared";
import { moneyLabel } from "@/components/partners/money";
import { cn } from "@/lib/utils";
import { chartTones, dashboardMuted, DashboardStatus } from "./dashboard-ui";
import styles from "./dashboard.module.css";

function width(value: number, scale: number) {
  return `${scale > 0 ? Math.min(100, Math.max(0, value / scale * 100)) : 0}%`;
}

export function ProgressBar({ value, total, label, tone = 0 }: {
  value: number;
  total: number;
  label: string;
  tone?: number;
}) {
  return (
    <div role="img" aria-label={label} className={cn(styles.track, "h-2 rounded-full")}>
      <div className="h-full rounded-full" style={{ width: width(value, total), background: chartTones[tone] }} />
    </div>
  );
}

export function ProgressRing({ value, label, center }: { value: number; label: string; center: string }) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <span role="img" aria-label={label} className="relative grid size-14 shrink-0 place-items-center">
      <svg className="absolute inset-0 size-full" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="24" fill="none" stroke="var(--dashboard-line)" strokeWidth="4" />
        <circle cx="28" cy="28" r="24" fill="none" stroke={chartTones[0]} strokeWidth="4" pathLength="100" strokeDasharray={`${percent} 100`} transform="rotate(-90 28 28)" />
      </svg>
      <span aria-hidden="true" className="text-xs font-semibold tabular-nums">{center}</span>
    </span>
  );
}

export function KpiBullet({ name, achieved, target, planned, unit, verified = true, showStatus = true }: {
  name: string;
  achieved: string;
  target: string | null;
  planned: string | null;
  unit: string;
  verified?: boolean;
  showStatus?: boolean;
}) {
  const actual = Number(achieved);
  const plan = planned === null ? null : Number(planned);
  const goal = Number(target);
  const scale = Math.max(goal, plan ?? 0, verified ? actual : 0);
  const behind = verified && plan !== null && actual < plan;
  const actualLabel = verified ? formatAmount(achieved) : "Awaiting verified figures";
  const planLabel = planned === null ? "No plan to date" : `${formatAmount(planned)} ${unit} planned`;
  const targetLabel = target === null ? "No target" : `Target ${formatAmount(target)} ${unit}`;
  const summary = `${name}. ${verified ? `${actualLabel} ${unit} achieved` : actualLabel}. ${planLabel}. ${targetLabel}.`;

  return (
    <div className="min-w-0 space-y-2 text-sm">
      <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
        <span className="min-w-0 break-words font-medium">{name}</span>
        <span className={cn(dashboardMuted, "break-words tabular-nums")}>
          {verified ? <><strong className="text-[var(--dashboard-ink)]">{actualLabel}</strong>{target === null ? ` ${unit}` : ` of ${formatAmount(target)} ${unit}`}</> : actualLabel}
        </span>
      </div>
      {scale > 0 ? (
        <div role="img" aria-label={summary} className={cn(styles.track, "relative h-2 rounded-full")}>
          {verified ? <div className="h-full rounded-full" style={{ width: width(actual, scale), background: chartTones[0] }} /> : null}
          {plan !== null ? (
            <span className="absolute -inset-y-1 w-0.5 bg-[var(--dashboard-ink)] ring-1 ring-[var(--dashboard-card)]" style={{ left: `clamp(0px, ${width(plan, scale)}, calc(100% - 2px))` }} />
          ) : null}
          {goal > 0 && goal < scale ? (
            <span className="absolute inset-y-0 w-0.5 bg-[var(--dashboard-card)] outline-1 outline-[var(--dashboard-ink)]" style={{ left: width(goal, scale) }} />
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {plan !== null ? <span className={cn(dashboardMuted, "text-xs tabular-nums")}>{planLabel}</span> : null}
        {(!verified && target !== null) || (goal > 0 && plan !== null && plan > goal) ? (
          <span className={cn(dashboardMuted, "text-xs tabular-nums")}>{targetLabel}</span>
        ) : null}
        {behind && showStatus ? <DashboardStatus icon={TrendingDown} tone={2}>Behind plan</DashboardStatus> : null}
      </div>
    </div>
  );
}

export function FundsBar({ currency, committed, released, utilised }: {
  currency: string;
  committed: string;
  released: string;
  utilised?: string;
}) {
  const labels = utilised === undefined ? ["Committed", "Released"] : ["Committed", "Released", "Utilised by projects"];
  const raw = utilised === undefined ? [committed, released] : [committed, released, utilised];
  const values = raw.map(Number);
  const amounts = raw.map((amount) => moneyLabel(currency, amount));
  const summary = labels.map((label, index) => `${label} ${amounts[index]}`).join(", ");
  const [commitment, release, spend = 0] = values;
  const nested = commitment >= release && release >= spend && spend >= 0;
  const segments = utilised === undefined ? [commitment - release, release] : [commitment - release, release - spend, spend];
  const maximum = Math.max(...values);

  return (
    <figure className="min-w-0 space-y-3" aria-label={`Funds in ${currency}`}>
      {nested ? (
        <div role="img" aria-label={summary} className={cn(styles.track, "flex h-4 flex-row-reverse overflow-hidden rounded-full")}>
          {segments.map((segment, i) => (
            <span key={labels[i]} className="h-full" style={{ width: width(segment, commitment), background: chartTones[i] }} />
          ))}
        </div>
      ) : null}
      <dl className={cn("grid gap-x-3 gap-y-2 sm:grid-cols-3", !nested ? "sm:grid-cols-1" : utilised === undefined && "sm:grid-cols-2")}>
        {labels.map((label, i) => (
          <div key={label} className="min-w-0 space-y-0.5">
            <dt className={cn(dashboardMuted, "flex items-center gap-1.5 text-xs")}>
              <span className="size-2 shrink-0 rounded-sm" style={{ background: chartTones[i] }} aria-hidden="true" />{label}
            </dt>
            <dd className="wrap-anywhere text-sm font-semibold tabular-nums">{amounts[i]}</dd>
            {!nested ? <ProgressBar value={values[i]} total={maximum} label={`${label} ${amounts[i]}`} tone={i} /> : null}
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function StatusBars({ name, rows, centered = false }: {
  name: string;
  rows: { label: string; value: number; tone: number; icon: LucideIcon }[];
  centered?: boolean;
}) {
  const maximum = Math.max(...rows.map(({ value }) => value));
  const summary = rows.map(({ label, value }) => `${label} ${value}`).join(", ");
  return (
    <figure className="space-y-2.5" role="img" aria-label={`${name}. ${summary}`}>
      {rows.map(({ label, value, tone, icon: Icon }) => (
        <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(2rem,1fr)_2ch] items-center gap-2 text-sm">
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon className="size-4 shrink-0" style={{ color: chartTones[tone] }} aria-hidden="true" />
            {label}
          </span>
          <div className={cn("flex h-3 overflow-hidden rounded-sm", centered && "justify-center")} aria-hidden="true">
            <span className="rounded-sm" style={{ width: width(value, maximum), background: chartTones[tone] }} />
          </div>
          <strong className="text-right tabular-nums">{value}</strong>
        </div>
      ))}
    </figure>
  );
}
