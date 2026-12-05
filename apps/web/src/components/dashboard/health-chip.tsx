import { AlertTriangle, CheckCircle2, Clock, TrendingDown } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type ProjectHealth } from "@nirman/shared";
import { Badge, type BadgeProps } from "@/components/ui/badge";

const STYLE: Record<ProjectHealth, { variant: BadgeProps["variant"]; Icon: typeof Clock }> = {
  overdue: { variant: "danger", Icon: AlertTriangle },
  stale: { variant: "warning", Icon: Clock },
  behind_plan: { variant: "warning", Icon: TrendingDown },
  on_track: { variant: "success", Icon: CheckCircle2 },
};

/** Status with an icon and a word, so colour is never the only signal. */
export function HealthChip({ status }: { status: ProjectHealth }) {
  const { variant, Icon } = STYLE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {PROJECT_HEALTH_LABELS[status]}
    </Badge>
  );
}
