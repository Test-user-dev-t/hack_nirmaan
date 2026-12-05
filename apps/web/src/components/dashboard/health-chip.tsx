import { AlertTriangle, CheckCircle2, Clock, TrendingDown } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type ProjectHealth } from "@nirman/shared";
import { cn } from "@/lib/utils";

const STYLE: Record<ProjectHealth, { className: string; Icon: typeof Clock }> = {
  overdue: { className: "border-red-300 bg-red-50 text-red-800", Icon: AlertTriangle },
  stale: { className: "border-amber-300 bg-amber-50 text-amber-900", Icon: Clock },
  behind_plan: { className: "border-orange-300 bg-orange-50 text-orange-900", Icon: TrendingDown },
  on_track: { className: "border-emerald-300 bg-emerald-50 text-emerald-800", Icon: CheckCircle2 },
};

/** Status with an icon and a word, so colour is never the only signal. */
export function HealthChip({ status }: { status: ProjectHealth }) {
  const { className, Icon } = STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold", className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {PROJECT_HEALTH_LABELS[status]}
    </span>
  );
}
