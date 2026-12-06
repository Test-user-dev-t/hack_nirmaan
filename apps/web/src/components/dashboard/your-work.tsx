import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertOctagon, ArrowRight, CheckCircle2, ClipboardCheck, Hourglass, Upload } from "lucide-react";
import { formatDate, type DashboardSummary, type ReviewQueueItem } from "@nirman/shared";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { daysSince, relativeDays } from "@/lib/format";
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
  indigo: "bg-indigo-50 text-indigo-600",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-600",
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

  return (
    <Card role="region" aria-labelledby="your-work-heading">
      <CardHeader>
        <CardTitle id="your-work-heading">Your work</CardTitle>
        <CardDescription>
          {tasks.length === 0
            ? "You are all caught up."
            : tasks.length === 1
              ? "1 thing needs you."
              : `${tasks.length} things need you, most urgent first.`}
        </CardDescription>
      </CardHeader>
      {tasks.length === 0 ? (
        <div className="flex items-center gap-3 border-t border-slate-100 px-5 py-4 text-sm text-slate-600">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          Nothing is waiting for you. New updates and reviews will show up here.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {tasks.map((task) => (
            <li key={task.key}>
              <Link
                href={task.href}
                className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50"
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", TONES[task.tone])} aria-hidden="true">
                  <task.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{task.title}</span>
                  <span className="block truncate text-xs text-slate-500">{task.detail}</span>
                </span>
                <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-indigo-700 sm:inline-flex">
                  {task.action}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 sm:hidden" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
