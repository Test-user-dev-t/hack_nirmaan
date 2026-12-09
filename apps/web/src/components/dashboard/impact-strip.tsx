import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { CountUp } from "./count-up";
import { impactFigures, type ImpactProjectKpis } from "./impact-band";

const MAX_FIGURES = 4;

function figureHref(projects: { id: string }[]): string {
  return projects.length === 1 ? `/projects/${projects[0]!.id}?tab=kpis` : "/projects";
}

/** Verified outcomes on brand blue. Each number links to the project(s) whose approved updates make it up. */
export function ImpactStrip({ byProject, partnerCount }: { byProject: ImpactProjectKpis[]; partnerCount: number }) {
  const figures = impactFigures(byProject).slice(0, MAX_FIGURES);
  return (
    <section
      aria-labelledby="impact-heading"
      className="relative overflow-hidden rounded-2xl bg-brand p-5 text-brand-foreground [--focus-color:var(--brand-border)] shadow-card sm:p-6"
    >
      <div className="relative flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-muted-foreground">Impact so far</p>
          <h2 id="impact-heading" className="mt-1 text-base font-semibold">
            Verified outcomes across {byProject.length} {byProject.length === 1 ? "project" : "projects"} and {partnerCount} CSR{" "}
            {partnerCount === 1 ? "partner" : "partners"}
          </h2>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-brand-muted-foreground">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Approved updates only
        </p>
      </div>
      {figures.length === 0 ? (
        <p className="relative mt-3 text-sm text-brand-muted-foreground">Outcome figures appear here once the first update is approved.</p>
      ) : (
        <ul className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {figures.map((figure) => (
            <li key={figure.label}>
              <Link
                href={figureHref(figure.projects)}
                className="group block rounded-xl bg-brand-panel p-3 ring-1 ring-brand-border transition-colors hover:underline"
              >
                <span className="block text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
                  <CountUp value={figure.value} />
                </span>
                <span className="mt-0.5 block text-xs font-medium text-brand-muted-foreground">{figure.label}</span>
                <span className="mt-2 flex items-center gap-1 text-[11px] text-brand-muted-foreground group-hover:text-brand-foreground">
                  {figure.projects.length === 1 ? figure.projects[0]!.name : `From ${figure.projects.length} projects`}
                  <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
