import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, FolderKanban, History, Plus, Users } from "lucide-react";
import {
  FIELD_SETUP_ROLES,
  hasRole,
  type DashboardSummary,
  type OpsOverview,
  type ReviewQueueItem,
} from "@nirman/shared";
import { canManageInUi, canReviewInUi, isOversightAdmin } from "@/lib/ui-permissions";
import { redirect } from "next/navigation";
import { homePathFor } from "@/components/layout/nav-items";
import {
  DueTargets,
  FreshnessChart,
  HealthCard,
  ImpactCard,
  NeedsYou,
  PartnersChart,
  PortfolioFinding,
  RecentlyUpdated,
  ReportingCard,
  TargetsChart,
  WaitingForReview,
  countByHealth,
  healthSegments,
  impactMeasures,
} from "@/components/dashboard/overview";
import { Meter, SegmentedBar } from "@/components/charts/figures";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { formatCount, formatLongDate, formatPercent, greeting } from "@/lib/format";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export const metadata = { title: "Dashboard" };

const NEEDS_YOU_LIMIT = 6;

/**
 * The dashboard answers "how is the portfolio doing, and what needs me?" with figures and charts.
 * It never lists every project: the full list, with search, filters and views, is on Projects.
 */
export default async function DashboardPage() {
  const { user } = await requireServerSession();
  if (user.role === "field" || user.role === "donor") {
    redirect(homePathFor(user.role));
  }
  const isReviewer = canReviewInUi(user);
  const isManager = canManageInUi(user);
  const isGovernanceAdmin = isOversightAdmin(user);
  const [summary, queue, ops] = await Promise.all([
    apiGet<DashboardSummary>("/api/dashboard/summary"),
    isReviewer ? apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue").then((r) => r.queue) : Promise.resolve([] as ReviewQueueItem[]),
    hasRole(user, FIELD_SETUP_ROLES) ? apiGet<OpsOverview>("/api/ops/overview").catch(() => null) : Promise.resolve(null),
  ]);

  const rows = summary.projects;
  const health = countByHealth(rows);
  const attention = summary.needsAttention;
  const firstName = user.name.split(" ")[0] ?? user.name;
  const onTrackShare = rows.length ? (health.on_track / rows.length) * 100 : 0;

  const header = (
    <PageHeader
      eyebrow={formatLongDate(summary.today)}
      title={`${greeting()}, ${firstName}`}
      description="How your projects stand today. Figures count approved updates only."
      actions={
        <>
          {isReviewer ? (
            <Link href="/reviews" className={buttonVariants({ variant: "outline" })}>
              <ClipboardCheck aria-hidden="true" />
              Review queue
              {queue.length > 0 ? (
                <span className="figures rounded-full bg-brand px-1.5 text-xs font-semibold text-on-brand">
                  {queue.length}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : null}
            </Link>
          ) : null}
          {isManager ? (
            <Link href="/projects/new" className={buttonVariants()}>
              <Plus aria-hidden="true" />
              New project
            </Link>
          ) : null}
          {isGovernanceAdmin ? (
            <>
              <Link href="/escalations" className={buttonVariants({ variant: "outline" })}>
                <AlertTriangle aria-hidden="true" />
                Escalations
              </Link>
              <Link href="/people" className={buttonVariants({ variant: "outline" })}>
                <Users aria-hidden="true" />
                People & roles
              </Link>
              <Link href="/audit" className={buttonVariants({ variant: "outline" })}>
                <History aria-hidden="true" />
                Activity log
              </Link>
            </>
          ) : null}
        </>
      }
    />
  );

  if (rows.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={isManager ? "Create the first project, or ask an admin to add you to one." : "You are not on any project yet. Ask an admin to add you to one."}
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

      <PortfolioFinding rows={rows} onTrackShare={onTrackShare} onTrackCount={health.on_track} attentionCount={attention.length} />

      <section aria-label="Headline figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Projects"
          value={formatCount(rows.length)}
          icon={FolderKanban}
          href="/projects"
          hint="Split by status below"
          footer={<SegmentedBar segments={healthSegments(health)} label="Projects by status" />}
        />
        <StatCard
          label="On track"
          value={formatPercent(onTrackShare)}
          icon={CheckCircle2}
          tone="emerald"
          href="/projects?health=on_track"
          hint={`${formatCount(health.on_track)} of ${formatCount(rows.length)} projects`}
          footer={<Meter percent={onTrackShare} color="var(--ok)" />}
        />
        <StatCard
          label="Need attention"
          value={formatCount(attention.length)}
          icon={AlertTriangle}
          tone={attention.length > 0 ? "red" : "emerald"}
          href="/projects?health=attention"
          hint={
            attention.length > 0
              ? `${formatCount(health.overdue)} overdue · ${formatCount(health.behind_plan)} behind · ${formatCount(health.stale)} stale`
              : "Nothing overdue, behind or stale"
          }
          footer={<SegmentedBar segments={healthSegments(health, ["overdue", "behind_plan", "stale"])} label="Projects needing attention" />}
        />
        <StatCard
          label="Milestones due in 30 days"
          value={formatCount(summary.counts.milestonesDueNext30Days)}
          icon={CalendarClock}
          tone="amber"
          hint={
            summary.counts.overdueMilestones > 0
              ? `${formatCount(summary.counts.overdueMilestones)} more are past their date`
              : "None past their date"
          }
          footer={
            <Meter
              percent={
                summary.counts.milestonesDueNext30Days + summary.counts.overdueMilestones > 0
                  ? (summary.counts.overdueMilestones / (summary.counts.milestonesDueNext30Days + summary.counts.overdueMilestones)) * 100
                  : 0
              }
              color="var(--bad)"
            />
          }
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ImpactCard measures={impactMeasures(rows)} />
        </div>
        <HealthCard rows={rows} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <NeedsYou rows={attention.slice(0, NEEDS_YOU_LIMIT)} total={attention.length} today={summary.today} />
        </div>
        {isReviewer ? <WaitingForReview queue={queue} today={summary.today} /> : <RecentlyUpdated rows={rows} today={summary.today} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TargetsChart rows={rows} />
        <PartnersChart rows={rows} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <FreshnessChart rows={rows} today={summary.today} />
        {ops ? <ReportingCard ops={ops} /> : isReviewer ? <RecentlyUpdated rows={rows} today={summary.today} /> : null}
        <DueTargets rows={rows} today={summary.today} />
      </div>
    </>
  );
}
