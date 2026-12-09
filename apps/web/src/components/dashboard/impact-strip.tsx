import Link from "next/link";
import { ArrowUpRight, BadgeCheck } from "lucide-react";
import { formatCount } from "@/lib/format";
import { impactFigures, type ImpactProjectKpis } from "./impact-band";

const MAX_FIGURES = 4;

function figureHref(projects: { id: string }[]): string {
  return projects.length === 1 ? `/projects/${projects[0]!.id}?tab=kpis` : "/projects";
}

/** Calm verified-outcomes band: sums approved OUTCOME KPIs by unit without combining unrelated metrics. */
export function ImpactStrip({ byProject, partnerCount }: { byProject: ImpactProjectKpis[]; partnerCount: number }) {
  const figures = impactFigures(byProject).slice(0, MAX_FIGURES);
  return (
    <section
      aria-labelledby="impact-heading"
      className="rounded-xl border border-slate-800 bg-[#0f1f42] p-5 text-white shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-white/10 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
            Verified Outcomes
          </p>
          <h2 id="impact-heading" className="mt-1 text-base font-semibold">
            Approved impact across {byProject.length} {byProject.length === 1 ? "project" : "projects"} and {partnerCount} CSR{" "}
            {partnerCount === 1 ? "partner" : "partners"}
          </h2>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-blue-100">
          <BadgeCheck className="h-4 w-4 text-amber-300" aria-hidden="true" />
          Report-eligible approved figures only
        </p>
      </div>
      {figures.length === 0 ? (
        <p className="mt-4 text-sm text-blue-100/85">
          Outcome figures appear here once the first progress update is approved.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {figures.map((figure) => (
            <li key={figure.label}>
              <Link
                href={figureHref(figure.projects)}
                className="group block rounded-lg border border-white/10 bg-white/[0.06] p-3.5 transition-colors hover:bg-white/[0.11] focus-visible:bg-white/[0.11]"
              >
                <span className="block text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {formatCount(figure.value)}
                </span>
                <span className="mt-1 block text-xs font-medium text-blue-50">{figure.label}</span>
                <span className="mt-2 flex items-center gap-1 text-[11px] text-blue-200 group-hover:text-white">
                  {figure.projects.length === 1 ? figure.projects[0]!.name : `Across ${figure.projects.length} projects`}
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
