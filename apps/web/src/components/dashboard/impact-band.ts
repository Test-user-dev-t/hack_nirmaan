import type { KpiProgress } from "@nirman/shared";

export interface ImpactFigure {
  label: string;
  value: number;
}

/**
 * Headline impact: approved OUTCOME figures added up per unit across projects (students with students,
 * never students with sessions). A unit with one KPI uses the KPI's name as its label.
 */
export function impactFigures(kpisByProject: KpiProgress[][]): ImpactFigure[] {
  const byUnit = new Map<string, { total: number; names: Set<string> }>();
  for (const kpi of kpisByProject.flat()) {
    if (kpi.type !== "OUTCOME") continue;
    const value = Number(kpi.achieved);
    if (!Number.isFinite(value)) continue;
    const entry = byUnit.get(kpi.unit) ?? { total: 0, names: new Set<string>() };
    entry.total += value;
    entry.names.add(kpi.name);
    byUnit.set(kpi.unit, entry);
  }
  return [...byUnit.entries()]
    .map(([unit, { total, names }]) => ({
      label: names.size === 1 ? [...names][0]! : unit.charAt(0).toUpperCase() + unit.slice(1),
      value: Math.round(total * 100) / 100,
    }))
    .sort((a, b) => b.value - a.value);
}
