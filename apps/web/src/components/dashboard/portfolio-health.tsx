import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, TrendingDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PROJECT_HEALTH_LABELS, type DashboardSummary, type ProjectHealth } from "@nirman/shared";
import { cn } from "@/lib/utils";

const ORDER: ProjectHealth[] = ["on_track", "behind_plan", "stale", "overdue"];

const STYLE: Record<ProjectHealth, { bar: string; dot: string; icon: LucideIcon }> = {
  on_track: { bar: "bg-success", dot: "text-success", icon: CheckCircle2 },
  behind_plan: { bar: "bg-chart-3", dot: "text-warning-text", icon: TrendingDown },
  stale: { bar: "bg-chart-3", dot: "text-warning-text", icon: Clock },
  overdue: { bar: "bg-destructive", dot: "text-destructive", icon: AlertTriangle },
};

/** One compact card: how many projects are in each state, as a single bar, plus milestone dates. */
export function PortfolioHealth({ summary }: { summary: DashboardSummary }) {
  const total = summary.projects.length;
  const counts = Object.fromEntries(ORDER.map((s) => [s, summary.projects.filter((p) => p.status === s).length])) as Record<ProjectHealth, number>;
  const onTrackShare = total === 0 ? 0 : Math.round((counts.on_track / total) * 100);

  return (
    <section aria-labelledby="portfolio-heading" className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="portfolio-heading" className="text-base font-semibold text-foreground">Portfolio health</h2>
          <p className="text-sm text-muted-foreground">
            {total === 0 ? "No projects yet." : `${counts.on_track} of ${total} ${total === 1 ? "project is" : "projects are"} on track.`}
          </p>
        </div>
        <p className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
          {onTrackShare}%<span className="ml-1 text-sm font-medium text-muted-foreground">on track</span>
        </p>
      </div>

      {total > 0 ? (
        <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {ORDER.filter((s) => counts[s] > 0).map((s) => (
            <div key={s} className={cn("motion-bar h-full first:rounded-l-full last:rounded-r-full", STYLE[s].bar)} style={{ width: `${(counts[s] / total) * 100}%` }} />
          ))}
        </div>
      ) : null}

      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {ORDER.map((s) => {
          const Icon = STYLE[s].icon;
          const content = (
            <>
              <Icon className={cn("h-4 w-4 shrink-0", STYLE[s].dot)} aria-hidden="true" />
              <span className="font-semibold tabular-nums text-foreground">{counts[s]}</span>
              <span className="truncate text-muted-foreground">{PROJECT_HEALTH_LABELS[s]}</span>
            </>
          );
          return (
            <li key={s}>
              {s !== "on_track" && counts[s] > 0 ? (
                <Link href="#needs-attention" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                  {content}
                </Link>
              ) : (
                <span className="flex items-center gap-2 px-2 py-1.5 text-sm">{content}</span>
              )}
            </li>
          );
        })}
        <li className="flex items-center gap-2 px-2 py-1.5 text-sm">
          <CalendarClock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-semibold tabular-nums text-foreground">{summary.counts.milestonesDueNext30Days}</span>
          <span className="truncate text-muted-foreground">Due in 30 days</span>
        </li>
        <li className="flex items-center gap-2 px-2 py-1.5 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <span className="font-semibold tabular-nums text-foreground">{summary.counts.overdueMilestones}</span>
          <span className="truncate text-muted-foreground">Milestones late</span>
        </li>
      </ul>
    </section>
  );
}
