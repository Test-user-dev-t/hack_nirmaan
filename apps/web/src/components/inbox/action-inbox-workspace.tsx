"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, Receipt, ShieldCheck } from "lucide-react";
import {
  PROJECT_HEALTH_LABELS,
  formatAmount,
  formatDate,
  type CheckQueueItem,
  type ExpenseQueueItem,
  type NotificationList,
  type PageInfo,
  type ProjectHealthRow,
  type ReviewQueueItem,
} from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldChecksQueuePanel } from "@/components/reviews/secondary-queues";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { apiGet } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { InboxNotifications } from "./inbox-notifications";
import { ExpenseInboxDetail } from "./expense-inbox-detail";

export type InboxQueue<T> = { queue: T[]; page: PageInfo };
type InboxFilter = "all" | "reviews" | "checks" | "expenses" | "risks" | "alerts";

function submissionHref(projectId: string, id: string) {
  return `/projects/${encodeURIComponent(projectId)}/submissions/${encodeURIComponent(id)}`;
}

export function ActionInboxWorkspace({ reviews, checks, expenses, risks, notifications }: {
  reviews: InboxQueue<ReviewQueueItem> | null;
  checks: InboxQueue<CheckQueueItem> | null;
  expenses: InboxQueue<ExpenseQueueItem> | null;
  risks: ProjectHealthRow[];
  notifications: NotificationList;
}) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const counts = { reviews: reviews?.page.total ?? 0, checks: checks?.page.total ?? 0, expenses: expenses?.page.total ?? 0, risks: risks.length };
  const openActions = counts.reviews + counts.checks + counts.expenses + counts.risks;
  const filters: { id: InboxFilter; label: string }[] = [
    { id: "all", label: "All work" },
    ...(reviews ? [{ id: "reviews" as const, label: `Final reviews (${counts.reviews})` }] : []),
    ...(checks ? [{ id: "checks" as const, label: `Field checks (${counts.checks})` }] : []),
    ...(expenses ? [{ id: "expenses" as const, label: `Expense bills (${counts.expenses})` }] : []),
    { id: "risks", label: `Project risks (${counts.risks})` },
    { id: "alerts", label: "Alerts feed" },
  ];

  const showQueue = (id: Exclude<InboxFilter, "all" | "alerts">) => filter === id || (filter === "all" && counts[id] > 0);

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div role="group" aria-label="Filter inbox" className="flex flex-wrap gap-2">
          {filters.map(({ id, label }) => (
            <Button key={id} size="sm" variant={filter === id ? "default" : "outline"} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </Button>
          ))}
        </div>
      </Card>

      {filter !== "alerts" ? (
        <section aria-label="Open responsibilities" className="space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">Waiting for action{filter === "all" ? ` (${openActions})` : ""}</h2>
            <p className="text-sm text-slate-600">Work clears from its queue when you record the decision or resolve the issue.</p>
          </div>
          {filter === "all" && openActions === 0 ? (
            <EmptyState icon={ClipboardCheck} title="You’re caught up" description="New reviews, field updates, bills and project risks will appear here." />
          ) : null}
          {reviews && showQueue("reviews") ? (
            <QueueSection
              key={queueKey(reviews, (item) => item.submissionId)}
              title="Final reviews" description="Review the figures and record a decision."
              endpoint="/api/reviews/queue" initial={reviews} id={(item) => item.submissionId}
              render={(item) => (
                <div className="space-y-1">
                  <Badge variant="warning"><ClipboardCheck aria-hidden="true" /> {item.isCorrection ? "Correction" : "Awaiting approval"}</Badge>
                  <Link className={taskLink} href={submissionHref(item.projectId, item.submissionId)}>{item.projectCode} · {item.projectName}</Link>
                  <p className="text-sm text-slate-600">{formatDate(item.periodStart)} to {formatDate(item.periodEnd)} · {item.submittedByName}</p>
                </div>
              )}
            />
          ) : null}
          {checks && showQueue("checks") ? (
            <QueueSection
              key={queueKey(checks, (item) => item.submissionId)}
              title="Field checks" description="Check the site’s update before it goes for final review."
              endpoint="/api/checks/queue" initial={checks} id={(item) => item.submissionId}
              render={(item) => <FieldTask item={item} />}
            />
          ) : null}
          {expenses && showQueue("expenses") ? (
            <QueueSection
              key={queueKey(expenses, (item) => item.expenseId)}
              title="Expense bills" description="Check the supporting bill or ask for a correction."
              endpoint="/api/notifications/expense-queue" initial={expenses} id={(item) => item.expenseId}
              render={(item) => <ExpenseTask item={item} />}
            />
          ) : null}
          {showQueue("risks") ? (
            <Card>
              <CardHeader>
                <CardTitle>Project risks</CardTitle>
                <CardDescription>Open the project to see what is overdue or behind plan.</CardDescription>
              </CardHeader>
              <CardContent>
                {risks.length === 0 ? <p className="text-sm text-slate-600">No project risks need your attention.</p> : (
                  <ul className="divide-y divide-slate-200">
                    {risks.map((project) => (
                      <li key={project.id} className="space-y-1 py-3">
                        <Badge variant={project.status === "overdue" ? "danger" : "warning"}>
                          <AlertTriangle aria-hidden="true" /> {PROJECT_HEALTH_LABELS[project.status]}
                        </Badge>
                        <Link href={`/projects/${project.id}`} className={taskLink}>{project.code} · {project.name}</Link>
                        {project.reasons[0] ? <p className="text-sm text-slate-600">{project.reasons[0]}</p> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </section>
      ) : null}

      <div hidden={filter !== "alerts" && filter !== "all"}>
        <InboxNotifications initial={notifications} />
      </div>
    </div>
  );
}

const taskLink = "block break-words font-semibold text-indigo-700 underline-offset-4 hover:underline";

function queueKey<T>(initial: InboxQueue<T>, id: (item: T) => string) {
  return initial.page.total + ":" + initial.queue.map(id).join(",");
}

function QueueSection<T>({ title, description, endpoint, initial, id, render }: {
  title: string; description: string; endpoint: string; initial: InboxQueue<T>;
  id: (item: T) => string; render: (item: T) => ReactNode;
}) {
  const [more, setMore] = useState<InboxQueue<T> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const next = (more?.page ?? initial.page).nextCursor;
  const items = [...new Map([...initial.queue, ...(more?.queue ?? [])].map((row) => [id(row), row])).values()];

  async function loadMore() {
    if (!next) return;
    setLoading(true);
    setError(false);
    try {
      const params = new URLSearchParams({ limit: "10", cursor: next });
      const result = await apiGet<InboxQueue<T>>(`${endpoint}?${params}`);
      setMore((previous) => ({ queue: [...(previous?.queue ?? []), ...result.queue], page: result.page }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
      <CardContent>
        {items.length === 0 ? <p className="text-sm text-slate-600">Nothing is waiting in this queue.</p> : (
          <ul className="divide-y divide-slate-200">{items.map((row) => <li className="py-3" key={id(row)}>{render(row)}</li>)}</ul>
        )}
        {error ? <Alert variant="error" role="alert" title="Could not load more items. Try again." /> : null}
        {next ? <Button className="mt-3" size="sm" variant="outline" loading={loading} onClick={() => void loadMore()}>Load more {title.toLowerCase()}</Button> : null}
      </CardContent>
    </Card>
  );
}

function FieldTask({ item }: { item: CheckQueueItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <Badge variant={item.escalated ? "danger" : "secondary"}><ShieldCheck aria-hidden="true" /> {item.escalated ? "Escalated" : "Waiting for first check"}</Badge>
        <Link className={taskLink} href={submissionHref(item.projectId, item.submissionId)}>{item.projectCode} · {item.projectName}</Link>
        <p className="text-sm text-slate-600">{item.siteName ?? "Project-wide"} · {item.submittedByName} · {item.waitingDays} days waiting</p>
      </div>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Check update</Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="[&_textarea]:placeholder:text-slate-600" title="Check this field update" description="Open the submission to review it, then record the first check.">
          <FieldChecksQueuePanel items={[item]} />
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function ExpenseTask({ item }: { item: ExpenseQueueItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <Badge variant={item.state === "queried" || !item.hasBill ? "warning" : "secondary"}>
          <Receipt aria-hidden="true" /> {item.state === "queried" ? "Queried" : item.hasBill ? "Bill attached" : "Missing bill"}
        </Badge>
        <p className="break-words font-semibold text-slate-900">{item.currency} {formatAmount(item.amount)} · {item.category}</p>
        <p className="break-words text-sm text-slate-600">{item.projectCode} · {item.description}</p>
      </div>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Check bill</Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent title="Check this expense bill" description={`${item.projectCode} · ${item.projectName}`}>
          <ExpenseInboxDetail item={item} />
          <Link className={cn(buttonVariants({ variant: "link" }), "mt-4")} href={`/projects/${item.projectId}?tab=funds`}>Open project funds</Link>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
