import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, CalendarClock, ClipboardCheck, FolderKanban, Plus, Target } from "lucide-react";
import {
  MANAGER_ROLES,
  ROLES,
  SUBMITTER_ROLES,
  pageQuerySchema,
  REVIEWER_ROLES,
  hasRole,
  type DashboardSummary,
  type ReviewQueueItem,
} from "@nirman/shared";
import { HEALTH_ORDER } from "@/components/dashboard/health-chip";
import {
  Freshness,
  HealthBreakdown,
  NeedsYou,
  RecentlyUpdated,
  TargetBands,
  WaitingForReview,
  countByHealth,
} from "@/components/dashboard/overview";
import { NeedsAcknowledgement } from "@/components/dashboard/needs-acknowledgement";
import { PageLoading } from "@/components/page-loading";
import { ImpactStrip } from "@/components/dashboard/impact-strip";
import { YourWork } from "@/components/dashboard/your-work";
import { GenerateDonorReport, PartnershipOverview } from "@/components/dashboard/partnership-overview";
import { loadPortfolio } from "@/components/projects/portfolio-data";
import { handleAccessError } from "@/lib/access";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { daysSince, formatCount, formatLongDate, formatPercent, greeting } from "@/lib/format";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Dashboard" };

const NEEDS_YOU_LIMIT = 6;

/**
 * The dashboard answers "how is the portfolio doing, and what needs me?" in figures and short lists.
 * It never lists every project: the full list, with search and filters, is on the Projects page.
 */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ ackCursor?: string | string[] }> }) {
  const { user } = await requireServerSession();
  if (!hasRole(user, ROLES)) redirect("/forbidden");
  const cursor = pageQuerySchema.shape.cursor.safeParse((await searchParams).ackCursor);
  const isReviewer = hasRole(user, REVIEWER_ROLES);
  const isManager = hasRole(user, MANAGER_ROLES);
  const [summary, queue] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    isReviewer ? apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue").then((r) => r.queue) : Promise.resolve([] as ReviewQueueItem[]),
  ]).catch(handleAccessError);
  const portfolio = user.role === "partnership"
    ? await loadPortfolio(summary, { includeFinances: true }).catch(handleAccessError)
    : null;

  const rows = summary.projects;
  const health = countByHealth(rows);
  const attention = summary.needsAttention;
  const firstName = user.name.split(" ")[0] ?? user.name;
  const kpis = rows.flatMap((row) => row.kpis).filter((kpi) => kpi.percentOfTarget !== null);
  const targetsMet = kpis.filter((kpi) => (kpi.percentOfTarget ?? 0) >= 100).length;
  const oldestWait = queue.length ? Math.max(...queue.map((item) => daysSince(item.submittedAt, summary.today))) : 0;

  const header = (
    <PageHeader
      eyebrow={formatLongDate(summary.today)}
      title="Dashboard"
      description={`${greeting()}, ${firstName}. Figures count approved updates only.`}
      actions={
        <>
          {isReviewer ? (
            <Link href="/reviews" className={buttonVariants({ variant: "outline" })}>
              <ClipboardCheck aria-hidden="true" />
              Review queue
              {queue.length > 0 ? (
                <span className="figures rounded-full bg-brand-soft px-1.5 text-xs font-semibold text-brand-ink">
                  {queue.length}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : null}
            </Link>
          ) : null}
          {portfolio ? <GenerateDonorReport projects={portfolio.rows} /> : null}
          {isManager ? (
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              New project
            </Link>
          ) : null}
        </>
      }
    />
  );

  const acknowledgements = user.role !== "admin" ? (
    <Suspense key={cursor.success ? cursor.data : undefined} fallback={<PageLoading label="Loading acknowledgements" />}>
      <NeedsAcknowledgement cursor={cursor.success ? cursor.data : undefined} />
    </Suspense>
  ) : null;

  if (rows.length === 0) {
    return (
      <>
        {header}
      {acknowledgements}
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={
            isManager
              ? "Create the first project, or ask an admin to add you to one."
              : "You are not on any project yet. Ask an admin to add you to one."
          }
          action={
            isManager ? (
              <Link href="/projects/new" className={buttonVariants()}>
                <Plus aria-hidden="true" />
                New project
              </Link>
            ) : null
          }
        />
      </>
    );
  }

  return (
    <>
      {header}
      {acknowledgements}

      <YourWork summary={summary} queue={queue} isReviewer={isReviewer} canSubmit={hasRole(user, SUBMITTER_ROLES)} isManager={isManager} />
      {portfolio ? <PartnershipOverview today={summary.today} rows={portfolio.rows} dues={portfolio.dues} queue={queue} /> : null}
      <section aria-label="Headline figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Projects"
          value={formatCount(rows.length)}
          icon={FolderKanban}
          href="/projects"
          hint={`${formatCount(health.on_track)} on track (${formatPercent((health.on_track / rows.length) * 100)})`}
          footer={
            <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              {HEALTH_ORDER.slice()
                .reverse()
                .map((status) => (
                  <span
                    key={status}
                    className={
                      status === "on_track" ? "bg-ok" : status === "stale" ? "bg-quiet" : status === "behind_plan" ? "bg-warn" : "bg-bad"
                    }
                    style={{ width: `${(health[status] / rows.length) * 100}%` }}
                  />
                ))}
            </div>
          }
        />
        <StatCard
          label="Need attention"
          value={formatCount(attention.length)}
          icon={AlertTriangle}
          tone={attention.length > 0 ? "red" : "emerald"}
          href="/projects?portfolio=overview&health=attention"
          hint={
            attention.length > 0
              ? `${formatCount(health.overdue)} overdue · ${formatCount(health.behind_plan)} behind · ${formatCount(health.stale)} quiet`
              : "Nothing overdue, behind or quiet"
          }
        />
        <StatCard
          label="Milestones due in 30 days"
          value={formatCount(summary.counts.milestonesDueNext30Days)}
          icon={CalendarClock}
          tone="amber"
          hint={
            summary.counts.overdueMilestones > 0
              ? `${formatCount(summary.counts.overdueMilestones)} already past their date`
              : "None past their date"
          }
        />
        {isReviewer ? (
          <StatCard
            label="Updates to review"
            value={formatCount(queue.length)}
            icon={ClipboardCheck}
            tone={oldestWait > 7 ? "amber" : "indigo"}
            href="/reviews"
            hint={queue.length > 0 ? `Oldest has waited ${oldestWait === 0 ? "less than a day" : `${oldestWait} days`}` : "All caught up"}
          />
        ) : (
          <StatCard
            label="Targets met"
            value={formatCount(targetsMet)}
            icon={Target}
            tone="emerald"
            hint={kpis.length > 0 ? `of ${formatCount(kpis.length)} targets with a commitment` : "No targets set yet"}
          />
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <NeedsYou rows={attention.slice(0, NEEDS_YOU_LIMIT)} total={attention.length} today={summary.today} />
        </div>
        <HealthBreakdown rows={rows} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TargetBands rows={rows} />
        </div>
        <div className="space-y-6">
          {isReviewer ? <WaitingForReview queue={queue} today={summary.today} /> : <RecentlyUpdated rows={rows} today={summary.today} />}
          <Freshness rows={rows} today={summary.today} />
        </div>
      </div>
      {portfolio ? (
        <ImpactStrip
          byProject={rows.map((project) => ({ projectId: project.id, projectName: project.name, kpis: project.kpis }))}
          partnerCount={new Set(rows.flatMap((project) => project.partners)).size}
        />
      ) : null}
    </>
  );
}
