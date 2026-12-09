import type { KpiProgress } from "@nirman/shared";
import { KpiBulletBar } from "@/components/ui/kpi-bullet-bar";

/** One 4-number bullet bar per KPI, against that KPI's target and planned milestone. */
export function KpiBars({
  kpis,
  pendingByKpiId,
}: {
  kpis: KpiProgress[];
  pendingByKpiId?: Record<string, string>;
}) {
  return <KpiBulletBar kpis={kpis} pendingByKpiId={pendingByKpiId} />;
}
