import type { KpiProgress } from "@nirman/shared";

export interface ImpactProjectKpis {
  projectId: string;
  projectName: string;
  kpis: KpiProgress[];
}

export interface ImpactFigure {
  label: string;
  value: number;
  /** The projects whose approved figures make up this number. */
  projects: { id: string; name: string }[];
}

/**
 * Headline impact: approved OUTCOME figures added up per unit across projects (students with students,
 * never students with sessions). A unit with one KPI uses the KPI's name as its label.
 */
export function impactFigures(byProject: ImpactProjectKpis[]): ImpactFigure[] {
  const byUnit = new Map<string, { total: number; names: Set<string>; projects: Map<string, string> }>();
  for (const { projectId, projectName, kpis } of byProject) {
    for (const kpi of kpis) {
      if (kpi.type !== "OUTCOME") continue;
      const value = Number(kpi.achieved);
      if (!Number.isFinite(value)) continue;
      const entry = byUnit.get(kpi.unit) ?? { total: 0, names: new Set<string>(), projects: new Map<string, string>() };
      entry.total += value;
      entry.names.add(kpi.name);
      if (value > 0) entry.projects.set(projectId, projectName);
      byUnit.set(kpi.unit, entry);
    }
  }
  return [...byUnit.entries()]
    .map(([unit, { total, names, projects }]) => ({
      label: names.size === 1 ? [...names][0]! : unit.charAt(0).toUpperCase() + unit.slice(1),
      value: Math.round(total * 100) / 100,
      projects: [...projects.entries()].map(([id, name]) => ({ id, name })),
    }))
    .sort((a, b) => b.value - a.value);
}
