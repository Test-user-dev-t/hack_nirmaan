import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertOctagon, ArrowRight, CheckCircle2, ClipboardCheck, Hourglass, Upload } from "lucide-react";
import { formatDate, type DashboardSummary, type ReviewQueueItem } from "@nirman/shared";
import { Card } from "@/components/ui/card";
import { daysSince, relativeDays } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STALE_AFTER_DAYS = 14;

interface Task {
  key: string;
  icon: LucideIcon;
  tone: "indigo" | "amber" | "red";
  title: string;
  detail: string;
  href: string;
  action: string;
}

const URGENCY = { red: 0, amber: 1, indigo: 2 } as const;

const TONES = {
  indigo: "bg-primary-muted text-primary",
  amber: "bg-warning-muted text-warning-text",
  red: "bg-destructive-muted text-destructive",
} as const;

const NEXT_BORDER = {
  indigo: "border-ring",
  amber: "border-warning-text",
  red: "border-destructive",
} as const;

function reviewTasks(queue: ReviewQueueItem[], today: string): Task[] {
  if (queue.length === 0) return [];
  const oldest = [...queue].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))[0]!;
  const waitingDays = daysSince(oldest.submittedAt, today);
  return [
    {
      key: "reviews",
      icon: ClipboardCheck,
      tone: waitingDays > 7 ? "amber" : "indigo",
      title: queue.length === 1 ? "1 update is waiting for your review" : `${queue.length} updates are waiting for your review`,
      detail: `Oldest: ${oldest.projectCode}, sent ${relativeDays(oldest.submittedAt, today)} by ${oldest.submittedByName}`,
      href: "/reviews",
      action: "Start reviewing",
    },
  ];
}

function updateTasks(summary: DashboardSummary): Task[] {
  return summary.projects
    .filter((p) => !p.latestSubmissionAt || daysSince(p.latestSubmissionAt, summary.today) >= STALE_AFTER_DAYS)
    .map((p) => ({
      key: `update-${p.id}`,
      icon: Upload,
      tone: "amber" as const,
      title: `Send a progress update for ${p.name}`,
      detail: p.latestSubmissionAt
        ? `Last update ${formatDate(p.latestSubmissionAt)} (${relativeDays(p.latestSubmissionAt, summary.today)})`
        : "No update sent yet",
      href: `/projects/${p.id}?tab=progress#submit`,
      action: "Send update",
    }));
}

function overdueTask(summary: DashboardSummary, isManager: boolean): Task[] {
  const count = summary.counts.overdueMilestones;
  if (count === 0) return [];
  return [
    {
      key: "overdue",
      icon: AlertOctagon,
      tone: "red",
      title: count === 1 ? "1 milestone is overdue" : `${count} milestones are overdue`,
      detail: isManager
        ? "Agree new dates with the partner, or check the latest progress."
        : "Record the progress made, or explain the delay in a comment.",
      href: "#needs-attention",
      action: "See which",
    },
  ];
}

function staleTask(summary: DashboardSummary): Task[] {
  const count = summary.counts.staleProjects;
  if (count === 0) return [];
  return [
    {
      key: "stale",
      icon: Hourglass,
      tone: "amber",
      title: count === 1 ? "1 project has had no update for 14+ days" : `${count} projects have had no update for 14+ days`,
      detail: "Ask the field team for an update.",
      href: "#needs-attention",
      action: "See which",
    },
  ];
}

/**
 * The few things this person should do next, built from data the dashboard already has.
 * Reviewers see their queue, submitters see projects without a recent update, managers see overdue work.
 */
export function YourWork({
  summary,
  queue,
  isReviewer,
  canSubmit,
  isManager,
}: {
  summary: DashboardSummary;
  queue: ReviewQueueItem[];
  isReviewer: boolean;
  canSubmit: boolean;
  isManager: boolean;
}) {
  const tasks = [
    ...(isReviewer ? reviewTasks(queue, summary.today) : []),
    ...(canSubmit ? updateTasks(summary) : []),
    ...overdueTask(summary, isManager),
    ...(isManager && !canSubmit ? staleTask(summary) : []),
  ].sort((a, b) => URGENCY[a.tone] - URGENCY[b.tone]);

  const [next, ...rest] = tasks;
  return (
    <section aria-labelledby="your-work-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="your-work-heading" className="text-lg font-semibold text-foreground">
          {next ? "Your next step" : "Your work"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {tasks.length === 0 ? "You are all caught up." : tasks.length === 1 ? "1 thing needs you." : `${tasks.length} things need you, most urgent first.`}
        </p>
      </div>
      {next ? (
        <Link
          href={next.href}
          className={cn(
            "group flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card transition-shadow hover:shadow-lg sm:flex-row sm:items-center sm:p-6",
            NEXT_BORDER[next.tone]
          )}
        >
          <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", TONES[next.tone])} aria-hidden="true">
            <next.icon className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold text-foreground sm:text-lg">{next.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{next.detail}</span>
          </span>
          <span className={cn(buttonVariants(), "shrink-0 self-start sm:self-auto")}>
            {next.action}
            <ArrowRight className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-success bg-success-muted p-5 text-sm text-success">
          <CheckCircle2 className="h-6 w-6 text-success" aria-hidden="true" />
          Nothing is waiting for you. New updates and reviews will show up here.
        </div>
      )}
      {rest.length > 0 ? (
        <Card>
          <h3 className="sr-only">Also waiting</h3>
          <ul className="divide-y divide-border">
            {rest.map((task) => (
              <li key={task.key}>
                <Link
                  href={task.href}
                  className="group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted focus-visible:bg-muted"
                >
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONES[task.tone])} aria-hidden="true">
                    <task.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">{task.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{task.detail}</span>
                  </span>
                  <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-primary sm:inline-flex">
                    {task.action}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground sm:hidden" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </section>
  );
}
