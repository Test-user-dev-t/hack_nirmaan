import { AlertTriangle, CheckCircle2, Clock, TrendingDown, type LucideIcon } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type ProjectHealth } from "@nirman/shared";
import { Badge, type BadgeProps } from "@/components/ui/badge";

/**
 * How each computed health status looks. The API decides the status; the screen only shows it.
 * "Stale" (no update for 14 days) is shown calm, not as a warning: it asks for a nudge, not alarm.
 */
export const HEALTH_META: Record<
  ProjectHealth,
  { label: string; variant: BadgeProps["variant"]; Icon: LucideIcon; bar: string; text: string }
> = {
  overdue: { label: PROJECT_HEALTH_LABELS.overdue, variant: "danger", Icon: AlertTriangle, bar: "bg-bad", text: "text-bad-ink" },
  behind_plan: { label: PROJECT_HEALTH_LABELS.behind_plan, variant: "warning", Icon: TrendingDown, bar: "bg-warn", text: "text-warn-ink" },
  stale: { label: PROJECT_HEALTH_LABELS.stale, variant: "quiet", Icon: Clock, bar: "bg-quiet", text: "text-quiet-ink" },
  on_track: { label: PROJECT_HEALTH_LABELS.on_track, variant: "success", Icon: CheckCircle2, bar: "bg-ok", text: "text-ok-ink" },
};

/** Theme colour for each status, for marks only (text stays in the text colours). */
export const HEALTH_COLOR: Record<ProjectHealth, string> = {
  on_track: "var(--ok)",
  stale: "var(--quiet)",
  behind_plan: "var(--warn)",
  overdue: "var(--bad)",
};

/** Most serious first. */
export const HEALTH_ORDER: ProjectHealth[] = ["overdue", "behind_plan", "stale", "on_track"];

/** Status with an icon and a word, so colour is never the only signal. */
export function HealthChip({ status }: { status: ProjectHealth }) {
  const { variant, Icon, label } = HEALTH_META[status];
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  );
}
