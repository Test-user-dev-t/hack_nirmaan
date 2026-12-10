import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, TrendingDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type DashboardSummary, type ProjectHealth } from "@nirman/shared";
import { cn } from "@/lib/utils";

const ORDER: ProjectHealth[] = ["on_track", "behind_plan", "stale", "overdue"];

const STYLE: Record<ProjectHealth, { bar: string; dot: string; icon: LucideIcon }> = {
  on_track: { bar: "bg-emerald-600", dot: "text-emerald-700", icon: CheckCircle2 },
  behind_plan: { bar: "bg-amber-500", dot: "text-amber-700", icon: TrendingDown },
  stale: { bar: "bg-orange-500", dot: "text-orange-700", icon: Clock },
  overdue: { bar: "bg-red-600", dot: "text-red-700", icon: AlertTriangle },
};

/** One compact stacked portfolio health distribution bar with clickable issue drill-downs. */
export function PortfolioHealth({ summary }: { summary: DashboardSummary }) {
  const total = summary.projects.length;
  const counts = Object.fromEntries(ORDER.map((s) => [s, summary.projects.filter((p) => p.status === s).length])) as Record<ProjectHealth, number>;
  const onTrackShare = total === 0 ? 0 : Math.round((counts.on_track / total) * 100);

  return (
    <section aria-labelledby="portfolio-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="portfolio-heading" className="text-base font-semibold text-slate-900">Portfolio health</h2>
          <p className="text-sm text-slate-500">
            {total === 0 ? "No projects to show yet." : `${counts.on_track} of ${total} ${total === 1 ? "project is" : "projects are"} on track.`}
          </p>
        </div>
        {total > 0 ? (
          <p className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
            {onTrackShare}%<span className="ml-1.5 text-sm font-normal text-slate-500">on track</span>
          </p>
        ) : null}
      </div>

      {total > 0 ? (
        <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          {ORDER.filter((s) => counts[s] > 0).map((s) => (
            <div key={s} className={cn("motion-bar h-full first:rounded-l-full last:rounded-r-full", STYLE[s].bar)} style={{ width: `${(counts[s] / total) * 100}%` }} />
          ))}
        </div>
      ) : null}

      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {ORDER.map((s) => {
          const Icon = STYLE[s].icon;
          const content = (
            <>
              <Icon className={cn("h-4 w-4 shrink-0", STYLE[s].dot)} aria-hidden="true" />
              <span className="font-semibold tabular-nums text-slate-900">{counts[s]}</span>
              <span className="text-slate-600">{PROJECT_HEALTH_LABELS[s]}</span>
            </>
          );
          return (
            <li key={s}>
              {s !== "on_track" && counts[s] > 0 ? (
                <Link href="#needs-attention" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                  {content}
                </Link>
              ) : (
                <span className="flex items-center gap-2 px-2 py-1.5 text-sm">{content}</span>
              )}
            </li>
          );
        })}
        <li className="flex items-center gap-2 px-2 py-1.5 text-sm">
          <CalendarClock className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <span className="font-semibold tabular-nums text-slate-900">{summary.counts.milestonesDueNext30Days}</span>
          <span className="text-slate-600">Milestones due in 30 days</span>
        </li>
        <li className="flex items-center gap-2 px-2 py-1.5 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span className="font-semibold tabular-nums text-slate-900">{summary.counts.overdueMilestones}</span>
          <span className="text-slate-600">Overdue milestones</span>
        </li>
      </ul>
    </section>
  );
}
