import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, Inbox } from "lucide-react";
import type { ProjectHealth, ProjectHealthRow, ReviewQueueItem } from "@nirman/shared";
import { cn } from "@/lib/utils";
import { daysSince, formatCount, formatPercent, relativeDays } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { HEALTH_META, HEALTH_ORDER, HealthChip } from "./health-chip";

/*
 * The dashboard's building blocks. Each one summarises; none lists every project. Detail lives one
 * click away in the portfolio, filtered to what was clicked. Bars here are plain HTML with the
 * number written beside them, so they read correctly without the picture.
 */

export function countByHealth(rows: readonly ProjectHealthRow[]): Record<ProjectHealth, number> {
  const counts: Record<ProjectHealth, number> = { overdue: 0, behind_plan: 0, stale: 0, on_track: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

/** One bar split by health, with a legend that links to each group. */
export function HealthBreakdown({ rows }: { rows: readonly ProjectHealthRow[] }) {
  const counts = countByHealth(rows);
  const total = rows.length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Portfolio health</CardTitle>
        <CardDescription>Worked out from milestones, targets and the latest approved update.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          {HEALTH_ORDER.slice()
            .reverse()
            .map((status) =>
              counts[status] > 0 ? (
                <span
                  key={status}
                  className={cn("motion-bar h-full first:rounded-l-full last:rounded-r-full", HEALTH_META[status].bar)}
                  style={{ width: `${(counts[status] / Math.max(total, 1)) * 100}%` }}
                />
              ) : null
            )}
        </div>
        <ul className="space-y-1">
          {HEALTH_ORDER.map((status) => {
            const { Icon, label, text } = HEALTH_META[status];
            const share = total ? (counts[status] / total) * 100 : 0;
            return (
              <li key={status}>
                <Link
                  href={`/projects?health=${status}`}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2"
                >
                  <Icon className={cn("h-4 w-4 shrink-0", text)} aria-hidden="true" />
                  <span className="flex-1 text-sm text-ink-2">{label}</span>
                  <span className="figures text-sm font-semibold text-ink">{formatCount(counts[status])}</span>
                  <span className="figures w-12 text-right text-xs text-ink-3">{formatPercent(share)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

const FRESHNESS = [
  { label: "This week", test: (d: number) => d <= 7, bar: "bg-ok" },
  { label: "8 to 14 days ago", test: (d: number) => d > 7 && d <= 14, bar: "bg-info" },
  { label: "15 to 30 days ago", test: (d: number) => d > 14 && d <= 30, bar: "bg-quiet" },
  { label: "Over a month ago", test: (d: number) => d > 30, bar: "bg-warn" },
] as const;

/** When projects last sent an approved update: the tracker's real problem is going quiet. */
export function Freshness({ rows, today }: { rows: readonly ProjectHealthRow[]; today: string }) {
  const days = rows.map((row) => (row.latestSubmissionAt ? daysSince(row.latestSubmissionAt, today) : null));
  const never = days.filter((d) => d === null).length;
  const groups = FRESHNESS.map((group) => ({ ...group, count: days.filter((d): d is number => d !== null && group.test(d)).length }));
  const max = Math.max(1, never, ...groups.map((g) => g.count));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Last update</CardTitle>
        <CardDescription>How recently each project sent progress.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="space-y-3">
          {[...groups, { label: "No update yet", count: never, bar: "bg-line-strong" }].map((group) => (
            <div key={group.label} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3">
              <dt className="truncate text-sm text-ink-2">{group.label}</dt>
              <dd className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <span className={cn("motion-bar block h-full rounded-full", group.bar)} style={{ width: `${(group.count / max) * 100}%` }} />
              </dd>
              <dd className="figures text-right text-sm font-medium text-ink">{formatCount(group.count)}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

const BANDS = [
  { label: "Target met", test: (p: number) => p >= 100, bar: "bg-ok" },
  { label: "75 to 99%", test: (p: number) => p >= 75 && p < 100, bar: "bg-ok/60" },
  { label: "50 to 74%", test: (p: number) => p >= 50 && p < 75, bar: "bg-info" },
  { label: "25 to 49%", test: (p: number) => p >= 25 && p < 50, bar: "bg-warn" },
  { label: "Under 25%", test: (p: number) => p < 25, bar: "bg-bad" },
] as const;

/**
 * Every target counted once, by how far along it is against its own target. Different measures
 * (students, saplings, rupees) are never added up or averaged together.
 */
export function TargetBands({ rows }: { rows: readonly ProjectHealthRow[] }) {
  const kpis = rows.flatMap((row) => row.kpis);
  const withTarget = kpis.filter((kpi) => kpi.percentOfTarget !== null);
  const noTarget = kpis.length - withTarget.length;
  const groups = BANDS.map((band) => ({ ...band, count: withTarget.filter((kpi) => band.test(kpi.percentOfTarget ?? 0)).length }));
  const max = Math.max(1, ...groups.map((g) => g.count));
  return (
    <Card>
      <CardHeader>
        <CardTitle>How targets are tracking</CardTitle>
        <CardDescription>
          {formatCount(withTarget.length)} targets across your projects, each measured against its own commitment.
          Different measures are never averaged together.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {kpis.length === 0 ? (
          <p className="text-sm text-ink-3">No targets have been set yet.</p>
        ) : (
          <dl className="space-y-3">
            {groups.map((group) => (
              <div key={group.label} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 sm:grid-cols-[8rem_1fr_3rem]">
                <dt className="text-sm text-ink-2">{group.label}</dt>
                <dd className="h-6 overflow-hidden rounded-md bg-surface-2" aria-hidden="true">
                  <span className={cn("motion-bar block h-full rounded-md", group.bar)} style={{ width: `${(group.count / max) * 100}%` }} />
                </dd>
                <dd className="figures text-right text-sm font-semibold text-ink">{formatCount(group.count)}</dd>
              </div>
            ))}
            {noTarget > 0 ? (
              <p className="pt-1 text-xs text-ink-3">{formatCount(noTarget)} more have no target set, so they are not counted here.</p>
            ) : null}
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

/** The few projects that most need someone, with the reason in words. */
export function NeedsYou({ rows, total, today }: { rows: readonly ProjectHealthRow[]; total: number; today: string }) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        actions={
          total > rows.length ? (
            <Link href="/projects?health=attention" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
              See all {formatCount(total)} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        <CardTitle>Needs attention</CardTitle>
        <CardDescription>Most serious first, with the reason.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-2 pb-2 sm:px-3">
        {rows.length === 0 ? (
          <EmptyState icon={CheckCircle2} kind="done" title="Every project is on track" description="Nothing is overdue, behind plan or quiet." className="mx-2 mb-3" />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/projects/${row.id}`} className="group flex items-start gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink group-hover:text-brand-ink" title={row.name}>
                        {row.name}
                      </span>
                      <span className="figures shrink-0 text-xs text-ink-3">{row.code}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-sm text-ink-3">{row.reasons[0] ?? "Needs a look"}</p>
                    <p className="mt-1 truncate text-xs text-ink-3">
                      {row.partners.join(", ") || "No partner"} ·{" "}
                      {row.latestSubmissionAt ? `updated ${relativeDays(row.latestSubmissionAt, today)}` : "no update yet"}
                    </p>
                  </div>
                  <HealthChip status={row.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Updates waiting for a reviewer, oldest first, with how long each has waited. */
export function WaitingForReview({ queue, today }: { queue: readonly ReviewQueueItem[]; today: string }) {
  const oldest = [...queue].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).slice(0, 5);
  return (
    <Card className="flex flex-col">
      <CardHeader
        actions={
          queue.length > 0 ? (
            <Link href="/reviews" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">
              Open queue <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null
        }
      >
        <CardTitle>Waiting for review</CardTitle>
        <CardDescription>{queue.length > 0 ? `${formatCount(queue.length)} updates, oldest first.` : "Updates appear here when they are sent."}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 px-2 pb-2 sm:px-3">
        {queue.length === 0 ? (
          <EmptyState icon={Inbox} kind="done" title="Nothing waiting" description="You have reviewed every update." className="mx-2 mb-3" />
        ) : (
          <ul className="divide-y divide-line">
            {oldest.map((item) => {
              const waited = daysSince(item.submittedAt, today);
              return (
                <li key={item.submissionId}>
                  <Link href={`/projects/${item.projectId}/submissions/${item.submissionId}`} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2">
                    <ClipboardCheck className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink group-hover:text-brand-ink">{item.projectName}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {item.isCorrection ? "Correction · " : ""}from {item.submittedByName}
                      </span>
                    </span>
                    <span className={cn("figures shrink-0 text-xs font-medium", waited > 7 ? "text-warn-ink" : "text-ink-3")}>
                      {waited === 0 ? "today" : `${waited} d`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** The latest approved updates across the portfolio. */
export function RecentlyUpdated({ rows, today }: { rows: readonly ProjectHealthRow[]; today: string }) {
  const recent = rows
    .filter((row) => row.latestSubmissionAt)
    .sort((a, b) => (b.latestSubmissionAt ?? "").localeCompare(a.latestSubmissionAt ?? ""))
    .slice(0, 5);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recently updated</CardTitle>
        <CardDescription>The latest progress sent in.</CardDescription>
      </CardHeader>
      <CardContent className="px-2 pb-2 sm:px-3">
        {recent.length === 0 ? (
          <p className="px-3 pb-3 text-sm text-ink-3">No updates have been sent yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((row) => (
              <li key={row.id}>
                <Link href={`/projects/${row.id}`} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink group-hover:text-brand-ink">{row.name}</span>
                    <span className="block truncate text-xs text-ink-3">{row.partners.join(", ") || row.code}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink-3">{relativeDays(row.latestSubmissionAt ?? today, today)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
