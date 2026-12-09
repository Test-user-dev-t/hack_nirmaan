import Link from "next/link";
import { ArrowRight, CalendarClock, Flag, Send, Target } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatDate, type DashboardSummary, type KpiProgress, type ProjectDetail } from "@nirman/shared";
import { HealthChip } from "@/components/dashboard/health-chip";
import { apiGet } from "@/lib/api-server";
import { daysSince, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";

const NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

function Tile({ icon: Icon, label, children, href, action }: { icon: LucideIcon; label: string; children: React.ReactNode; href?: string; action?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 bg-card p-5">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </p>
      <div className="min-w-0 flex-1 text-sm text-muted-foreground">{children}</div>
      {href && action ? (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          {action}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

/** A circle that fills with progress toward the target; the number is always written out too. */
function Ring({ percent }: { percent: number }) {
  const r = 26;
  const filled = Math.min(100, Math.max(0, percent));
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-muted" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${filled} 100`}
        className={cn("motion-ring", filled >= 100 ? "stroke-success" : "stroke-primary")}
      />
    </svg>
  );
}

function keyOutcome(kpis: KpiProgress[]): KpiProgress | null {
  const withTarget = kpis.filter((k) => k.percentOfTarget !== null);
  return withTarget.find((k) => k.type === "OUTCOME") ?? withTarget[0] ?? kpis[0] ?? null;
}

function nextMilestone(project: ProjectDetail) {
  const sorted = [...project.milestones].sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  return sorted.find((m) => m.status === "overdue") ?? sorted.find((m) => m.status !== "overdue") ?? null;
}

/** The project in four answers: is it healthy, what is next, when did we last hear, how far toward the goal. */
export async function ProjectGlance({ project }: { project: ProjectDetail }) {
  const summary = await apiGet<DashboardSummary>("/api/dashboard/summary");
  const row = summary.projects.find((p) => p.id === project.id);
  const milestone = nextMilestone(project);
  const outcome = keyOutcome(row?.kpis ?? []);
  const base = `/projects/${project.id}`;
  const stale = row?.latestSubmissionAt ? daysSince(row.latestSubmissionAt, summary.today) > 14 : true;

  return (
    <section
      aria-label="Project at a glance"
      className="grid gap-px overflow-hidden rounded-2xl border border-border bg-muted shadow-card sm:grid-cols-2 xl:grid-cols-4"
    >
      <Tile icon={Target} label="Health">
        {row ? (
          <>
            <HealthChip status={row.status} />
            <p className="mt-2">{row.reasons[0] ?? "Milestones, targets and updates are all on time."}</p>
          </>
        ) : (
          <p className="text-muted-foreground">Not available.</p>
        )}
      </Tile>

      <Tile icon={Flag} label="Next milestone" href={`${base}?tab=milestones`} action="All milestones">
        {milestone ? (
          <>
            <p className="font-semibold text-foreground">{milestone.title}</p>
            <p className={cn("mt-1 flex items-center gap-1.5", milestone.status === "overdue" ? "font-medium text-destructive" : "text-muted-foreground")}>
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              {milestone.status === "overdue" ? `Was due ${formatDate(milestone.targetDate)}` : `Due ${formatDate(milestone.targetDate)}`}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">No milestones planned yet.</p>
        )}
      </Tile>

      <Tile icon={Send} label="Latest update" href={`${base}?tab=progress`} action="See progress">
        {row?.latestSubmissionAt ? (
          <>
            <p className="font-semibold text-foreground">{formatDate(row.latestSubmissionAt)}</p>
            <p className={cn("mt-1", stale ? "font-medium text-warning-text" : "text-muted-foreground")}>
              {relativeDays(row.latestSubmissionAt, summary.today)}
              {stale ? ", time for a new update" : ""}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">No update sent yet.</p>
        )}
      </Tile>

      <Tile icon={Target} label="Key outcome" href={`${base}?tab=kpis`} action="All KPIs">
        {outcome ? (
          <div className="flex items-center gap-3">
            {outcome.percentOfTarget !== null ? <Ring percent={outcome.percentOfTarget} /> : null}
            <div className="min-w-0">
              <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {NUMBER.format(Number(outcome.achieved))}
                {outcome.target ? <span className="text-sm font-medium text-muted-foreground"> / {NUMBER.format(Number(outcome.target))}</span> : null}
              </p>
              <p className="truncate text-muted-foreground">{outcome.name}</p>
              {outcome.percentOfTarget !== null ? <p className="text-xs text-muted-foreground">{outcome.percentOfTarget}% of target, approved only</p> : null}
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground">No KPIs yet.</p>
        )}
      </Tile>
    </section>
  );
}
