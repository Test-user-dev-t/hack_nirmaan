import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardCheck, Receipt, ShieldAlert, Upload, UserPlus } from "lucide-react";
import { formatAmount, formatDate } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkCountSync } from "./work-count-sync";
import { WorkCheckDrawer } from "./work-check-drawer";
import type { DashboardWork } from "./work-data";

interface WorkEntry {
  key: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  priority: number;
  urgent?: boolean;
  href?: string;
  label?: string;
  action?: (primary: boolean) => ReactNode;
}

export function YourWork({ work }: { work: DashboardWork | null }) {
  if (!work) return (
    <section aria-labelledby="your-work">
      <h2 id="your-work" className="mb-3 text-lg font-semibold text-slate-900">Your work</h2>
      <Alert variant="error" title="Could not load your work">
        <a href="/dashboard" className="underline underline-offset-4">Reload dashboard</a>
      </Alert>
    </section>
  );

  const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;
  const entries: WorkEntry[] = [
    ...work.checks.map((item) => ({
      key: `check-${item.submissionId}`, icon: ShieldAlert, title: item.siteName ?? item.projectName,
      detail: `${item.projectName} · ${item.escalated ? "Escalated" : "First check"} · Sent ${formatDate(item.submittedAt)}`,
      action: (primary: boolean) => <WorkCheckDrawer check={item} primary={primary} />, urgent: item.escalated,
      priority: item.escalated ? 0 : 2,
    })),
    ...work.reports.map((item) => ({
      key: `report-${item.id}`, icon: CalendarClock, title: item.kindLabel,
      detail: `${item.projectName} · Due ${formatDate(item.dueOn)}`,
      href: `${projectPath(item.projectId)}?tab=reports`, label: "Follow up on report", urgent: true, priority: 1,
    })),
    ...work.reviews.map((item) => ({
      key: `review-${item.submissionId}`, icon: ClipboardCheck, title: item.projectName,
      detail: `Final review · ${item.submittedByName} · Sent ${formatDate(item.submittedAt)}`,
      href: `/reviews?id=${encodeURIComponent(item.submissionId)}`, label: "Review update", priority: 3,
    })),
    ...work.expenses.map((item) => ({
      key: `expense-${item.id}`, icon: Receipt, title: item.description || item.category,
      detail: `${item.projectName} · ${item.currency} ${formatAmount(item.amount)} · ${item.hasBill ? "Bill attached" : "No bill attached"}`,
      action: (primary: boolean) => <WorkCheckDrawer expense={item} primary={primary} />, priority: 4,
    })),
    ...work.sites.map((item) => ({
      key: `site-${item.id}`, icon: UserPlus, title: item.name,
      detail: `${item.projectName} · Site needs a field coordinator`,
      href: `${projectPath(item.projectId)}?tab=team#member-role`, label: "Assign coordinator", priority: 5,
    })),
    ...work.updates.map((item) => ({
      key: `update-${item.id}`, icon: Upload, title: item.name,
      detail: "No recent progress update",
      href: `${projectPath(item.id)}?tab=progress#submit`, label: "Submit progress", priority: 6,
    })),
  ];
  entries.sort((a, b) => a.priority - b.priority);

  if (entries.length === 0) return (
    <section aria-labelledby="your-work">
      <WorkCountSync counts={work.counts} />
      <h2 id="your-work" className="mb-3 text-lg font-semibold text-slate-900">Your work</h2>
      <EmptyState compact icon={CheckCircle2} title="You’re caught up" description="New work for your role will appear here." />
    </section>
  );

  return (
    <section aria-labelledby="your-work">
      <WorkCountSync counts={work.counts} />
      <Card>
        <CardHeader>
          <CardTitle id="your-work" className="text-lg">Your work</CardTitle>
        </CardHeader>
        <ol className="divide-y divide-slate-200 border-t border-slate-200">
          {entries.map(({ key, icon: Icon, title, detail, href, label, action, urgent }, index) => (
            <li key={key} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:px-5">
              <span className={`grid size-9 place-items-center rounded-lg ${urgent ? "bg-amber-50 text-amber-800" : "bg-indigo-50 text-indigo-700"}`} aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="break-words text-sm font-semibold text-slate-900">{title}</p>
                <p className="break-words text-sm text-slate-600">{detail}</p>
              </div>
              <div className="col-start-2 justify-self-start sm:col-start-auto sm:justify-self-end">
                {href ? (
                  <Link href={href} aria-label={`${label} for ${title}`} className={buttonVariants({ variant: index === 0 ? "default" : "outline", size: "sm" })}>
                    {label} <ArrowRight aria-hidden="true" />
                  </Link>
                ) : action?.(index === 0)}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}
