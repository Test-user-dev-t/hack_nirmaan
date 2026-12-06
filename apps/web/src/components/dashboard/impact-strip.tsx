import { Building2, FolderKanban, Sparkles } from "lucide-react";
import type { KpiProgress } from "@nirman/shared";
import { CountUp } from "./count-up";
import { impactFigures } from "./impact-band";

const MAX_FIGURES = 4;

/** Impact counters in Nirmaan's style: big numbers on brand blue, approved data only. */
export function ImpactStrip({
  kpisByProject,
  projectCount,
  partnerCount,
}: {
  kpisByProject: KpiProgress[][];
  projectCount: number;
  partnerCount: number;
}) {
  const figures = impactFigures(kpisByProject).slice(0, MAX_FIGURES);
  return (
    <section
      aria-labelledby="impact-heading"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b1d45] via-[#0f2a66] to-[#1d4ed8] p-5 text-white shadow-card sm:p-6"
    >
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-300">Impact so far</p>
          <h2 id="impact-heading" className="mt-1 text-lg font-semibold">Verified outcomes across your projects</h2>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-blue-100">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Approved updates only
        </p>
      </div>
      <dl className="relative mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {figures.map((figure) => (
          <div key={figure.label} className="flex flex-col-reverse">
            <dt className="mt-1 text-xs font-medium text-blue-100">{figure.label}</dt>
            <dd className="text-3xl font-bold tracking-tight tabular-nums">
              <CountUp value={figure.value} />
            </dd>
          </div>
        ))}
        <div className="flex flex-col-reverse">
          <dt className="mt-1 flex items-center gap-1.5 text-xs font-medium text-blue-100">
            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
            Projects
          </dt>
          <dd className="text-3xl font-bold tracking-tight tabular-nums">{projectCount}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="mt-1 flex items-center gap-1.5 text-xs font-medium text-blue-100">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            CSR partners
          </dt>
          <dd className="text-3xl font-bold tracking-tight tabular-nums">{partnerCount}</dd>
        </div>
      </dl>
      {figures.length === 0 ? (
        <p className="relative mt-3 text-sm text-blue-100">Outcome figures appear here once the first update is approved.</p>
      ) : null}
    </section>
  );
}
