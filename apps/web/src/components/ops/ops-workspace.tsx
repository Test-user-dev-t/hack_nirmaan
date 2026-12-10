"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, RotateCcw, Users, Wallet } from "lucide-react";
import {
  EXPENSE_CHECK_ROLES,
  hasRole,
  type AuthenticatedUser,
  type CheckQueueItem,
  type ExpenseQueueItem,
  type OpsOverview,
  type PageInfo,
  type ReviewQueueItem,
  formatDate,
} from "@nirman/shared";
import { canCheckExpensesInUi, canCheckFieldInUi, canReviewInUi, isOversightAdmin } from "@/lib/ui-permissions";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { toast } from "@/components/ui/toast";

const QUEUE_PAGE_SIZE = 25;

export function OpsWorkspace({
  user,
  initialOverview,
  initialChecks,
  initialCheckPage,
  initialExpenses,
  initialExpensePage,
  initialReviews,
  initialReviewTotal,
}: {
  user: AuthenticatedUser;
  initialOverview: OpsOverview;
  initialChecks: CheckQueueItem[];
  initialCheckPage: PageInfo;
  initialExpenses: ExpenseQueueItem[];
  initialExpensePage: PageInfo;
  initialReviews: ReviewQueueItem[];
  initialReviewTotal: number;
}) {
  const router = useRouter();
  const [overview, setOverview] = useState(initialOverview);
  const [checks, setChecks] = useState(initialChecks);
  const [checkPage, setCheckPage] = useState(initialCheckPage);
  const [checkCursors, setCheckCursors] = useState<(string | null)[]>([null]);
  const [loadingChecks, setLoadingChecks] = useState(false);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [expensePage, setExpensePage] = useState(initialExpensePage);
  const [expenseCursors, setExpenseCursors] = useState<(string | null)[]>([null]);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [reviews, setReviews] = useState(initialReviews);
  const [reviewTotal, setReviewTotal] = useState(initialReviewTotal);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const canLoadExpenses = hasRole(user, EXPENSE_CHECK_ROLES);
  const canDecideExpenses = canCheckExpensesInUi(user);
  const canReviewFinal = canReviewInUi(user);
  const readOnlyOversight = isOversightAdmin(user);
  const checkPageNumber = checkCursors.length;
  const expensePageNumber = expenseCursors.length;

  async function loadCheckPage(pageIndex: number, cursor: string | null): Promise<void> {
    setLoadingChecks(true);
    try {
      const params = new URLSearchParams({ limit: String(QUEUE_PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);
      const data = await apiGet<{ queue: CheckQueueItem[]; page: PageInfo }>(`/api/checks/queue?${params.toString()}`);
      setChecks(data.queue);
      setCheckPage(data.page);
      setCheckCursors((previous) => [...previous.slice(0, pageIndex), cursor]);
    } catch (error) {
      toast.error("Could not load field checks", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoadingChecks(false);
    }
  }

  function changeCheckPage(targetPage: number): void {
    if (targetPage > checkPageNumber && checkPage.nextCursor) {
      void loadCheckPage(checkPageNumber, checkPage.nextCursor);
    } else if (targetPage < checkPageNumber) {
      void loadCheckPage(targetPage - 1, checkCursors[targetPage - 1] ?? null);
    }
  }

  async function loadExpensePage(pageIndex: number, cursor: string | null): Promise<void> {
    setLoadingExpenses(true);
    try {
      const params = new URLSearchParams({ limit: String(QUEUE_PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);
      const data = await apiGet<{ queue: ExpenseQueueItem[]; page: PageInfo }>(
        `/api/expense-checks/queue?${params.toString()}`
      );
      setExpenses(data.queue);
      setExpensePage(data.page);
      setExpenseCursors((previous) => [...previous.slice(0, pageIndex), cursor]);
    } catch (error) {
      toast.error("Could not load spending checks", error instanceof Error ? error.message : "Try again.");
    } finally {
      setLoadingExpenses(false);
    }
  }

  function changeExpensePage(targetPage: number): void {
    if (targetPage > expensePageNumber && expensePage.nextCursor) {
      void loadExpensePage(expensePageNumber, expensePage.nextCursor);
    } else if (targetPage < expensePageNumber) {
      void loadExpensePage(targetPage - 1, expenseCursors[targetPage - 1] ?? null);
    }
  }

  async function refresh(): Promise<void> {
    const [nextOv, nextChecks, nextExp, nextReviews] = await Promise.all([
      apiGet<OpsOverview>("/api/ops/overview"),
      apiGet<{ queue: CheckQueueItem[]; page: PageInfo }>(`/api/checks/queue?limit=${QUEUE_PAGE_SIZE}`),
      canLoadExpenses
        ? apiGet<{ queue: ExpenseQueueItem[]; page: PageInfo }>(`/api/expense-checks/queue?limit=${QUEUE_PAGE_SIZE}`)
        : Promise.resolve(null),
      canReviewFinal
        ? apiGet<{ queue: ReviewQueueItem[]; page: { total: number } }>("/api/reviews/queue?limit=5")
        : Promise.resolve(null),
    ]);
    setOverview(nextOv);
    setChecks(nextChecks.queue);
    setCheckPage(nextChecks.page);
    setCheckCursors([null]);
    if (nextExp) {
      setExpenses(nextExp.queue);
      setExpensePage(nextExp.page);
      setExpenseCursors([null]);
    }
    if (nextReviews) {
      setReviews(nextReviews.queue);
      setReviewTotal(nextReviews.page.total);
    }
    router.refresh();
  }

  async function decideSubmission(item: CheckQueueItem, decision: "PASSED" | "CHANGES_REQUESTED"): Promise<void> {
    const comment = notes[item.submissionId]?.trim() || null;
    if (decision === "CHANGES_REQUESTED" && !comment) {
      toast.error("Comment required", "Explain what needs to change before sending back.");
      return;
    }
    setBusyId(item.submissionId);
    try {
      await apiPost(`/api/submissions/${item.submissionId}/checks`, { decision, comment });
      toast.success(decision === "PASSED" ? "First check passed" : "Sent back to field coordinator");
      await refresh();
    } catch (e) {
      toast.error("Check failed", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideExpense(item: ExpenseQueueItem, decision: "VERIFIED" | "QUERIED"): Promise<void> {
    const note = notes[item.expenseId]?.trim() || null;
    if (decision === "QUERIED" && !note) {
      toast.error("Note required", "Say what is wrong or missing on this expense.");
      return;
    }
    setBusyId(item.expenseId);
    try {
      await apiPost(`/api/projects/${item.projectId}/money/expenses/${item.expenseId}/checks`, {
        decision,
        note,
      });
      toast.success(decision === "VERIFIED" ? "Expense verified" : "Expense queried");
      await refresh();
    } catch (e) {
      toast.error("Expense check failed", e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={canReviewFinal ? "PARTNERSHIP & OPERATIONS" : "OPERATIONS & VERIFICATION"}
        title="Action centre"
        description={
          readOnlyOversight
            ? "Escalation oversight: track overdue field checks, pending bill verifications, and missing site reports."
            : canReviewFinal
              ? "Final reviews, escalated field checks, and project reporting follow-up."
              : "First checks on field updates, finance verification on spending, and sites missing reports."
        }
        meta={readOnlyOversight ? <Badge variant="secondary">Oversight view · Read-only</Badge> : undefined}
        actions={
          readOnlyOversight ? (
            <Link href="/people" className={buttonVariants({ variant: "outline" })}>
              <Users aria-hidden="true" />
              Manage people & roles
            </Link>
          ) : undefined
        }
      />

      {canReviewFinal ? (
        <Card>
          <CardHeader
            actions={
              <Link href="/reviews" className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">
                Open review queue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Final reviews ({formatCount(reviewTotal)})
            </CardTitle>
            <CardDescription>Updates waiting for a Partnership decision, oldest first.</CardDescription>
          </CardHeader>
          <CardContent>
            {reviews.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-ink-3">
                <CheckCircle2 className="h-4 w-4 text-ok-ink" aria-hidden="true" />
                Nothing is waiting for final review.
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {reviews.slice(0, 5).map((item) => (
                  <li key={item.submissionId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <Link
                        href={`/reviews?id=${encodeURIComponent(item.submissionId)}`}
                        className="font-medium text-ink hover:text-brand-ink hover:underline"
                      >
                        {item.projectCode} · {item.projectName}
                      </Link>
                      <p className="text-xs text-ink-3">
                        {formatDate(item.periodStart)} to {formatDate(item.periodEnd)} · from {item.submittedByName}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {item.isCorrection ? (
                        <span className="inline-flex items-center gap-1 text-xs text-warn-ink">
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Correction
                        </span>
                      ) : null}
                      <Link href={`/reviews?id=${encodeURIComponent(item.submissionId)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        Review
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-brand-ink" aria-hidden="true" />
            {canReviewFinal ? "Escalated field checks" : "Field updates awaiting first check"} ({formatCount(checkPage.total)})
          </CardTitle>
          <CardDescription>
            {canReviewFinal
              ? "Field updates waiting past the Operations first-check window."
              : "Operations checks field updates before Partnership final review. You cannot check your own update."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {checks.length === 0 ? (
            <p className="text-sm text-ink-3">
              {checkPage.total === 0 ? "No field updates waiting for first check." : "No updates on this page."}
            </p>
          ) : (
            checks.map((item) => (
              <div key={item.submissionId} className="rounded-lg border border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className="font-medium text-ink hover:text-brand-ink hover:underline"
                    >
                      {item.projectCode} · {item.projectName}
                    </Link>
                    <p className="text-xs text-ink-3">
                      {item.siteName ?? "Site"} · {item.periodStart} → {item.periodEnd} · from {item.submittedByName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.escalated ? <Badge variant="warning">Waiting {item.waitingDays}d</Badge> : <Badge variant="secondary">{item.waitingDays}d</Badge>}
                    {item.isCorrection ? <Badge variant="info">Correction</Badge> : null}
                  </div>
                </div>
                {canCheckFieldInUi(user, item.escalated) ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Input
                      className="max-w-md"
                      placeholder="Check note (required if asking for changes)"
                      value={notes[item.submissionId] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [item.submissionId]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.submissionId}
                      onClick={() => void decideSubmission(item, "CHANGES_REQUESTED")}
                    >
                      Request changes
                    </Button>
                    <Button
                      size="sm"
                      disabled={busyId === item.submissionId}
                      onClick={() => void decideSubmission(item, "PASSED")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Pass check
                    </Button>
                  </div>
                ) : readOnlyOversight ? (
                  <p className="mt-2 text-xs text-ink-3">
                    {item.escalated
                      ? "Escalated past 3 days — awaiting Operations or Partnership check."
                      : "Awaiting Operations first check."}
                  </p>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
        <Pagination
          page={checkPageNumber}
          pageSize={QUEUE_PAGE_SIZE}
          total={checkPage.total}
          onPageChange={changeCheckPage}
          disabled={loadingChecks || busyId !== null}
          noun="updates"
        />
      </Card>

      {canLoadExpenses ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Spending awaiting verification ({formatCount(expensePage.total)})
            </CardTitle>
            <CardDescription>Verify recorded expenses against their bills, or query discrepancies.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {expenses.length === 0 ? (
              <p className="text-sm text-ink-3">
                {expensePage.total === 0 ? "No expenses awaiting verification." : "No expenses on this page."}
              </p>
            ) : (
              expenses.map((item) => (
                <div key={item.expenseId} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">
                        {item.projectCode} · {item.category} — {item.currency} {item.amount}
                      </p>
                      <p className="text-xs text-ink-3">
                        {item.description} · {item.spentOn} · recorded by {item.recordedByName}
                      </p>
                    </div>
                    <Badge variant={item.state === "queried" ? "warning" : "secondary"}>{item.state}</Badge>
                  </div>
                  {canDecideExpenses ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Input
                        className="max-w-md"
                        placeholder="Verification note (required if querying)"
                        value={notes[item.expenseId] ?? ""}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [item.expenseId]: e.target.value }))}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === item.expenseId}
                        onClick={() => void decideExpense(item, "QUERIED")}
                      >
                        Query
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyId === item.expenseId}
                        onClick={() => void decideExpense(item, "VERIFIED")}
                      >
                        Verify
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
          <Pagination
            page={expensePageNumber}
            pageSize={QUEUE_PAGE_SIZE}
            total={expensePage.total}
            onPageChange={changeExpensePage}
            disabled={loadingExpenses || busyId !== null}
            noun="expenses"
          />
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warn-ink" aria-hidden="true" />
            Project reporting status ({overview.month.start} → {overview.month.end})
          </CardTitle>
          <CardDescription>Sites missing an update for the latest reporting month, open blockers, and spend.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-3">
                  <th className="py-2 pr-4">Project</th>
                  <th className="py-2 pr-4">Sites not reported</th>
                  <th className="py-2 pr-4">Awaiting first check</th>
                  <th className="py-2 pr-4">Changes requested</th>
                  <th className="py-2 pr-4">Open blockers</th>
                  <th className="py-2">Spent / Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {overview.projects.map((p) => (
                  <tr key={p.projectId}>
                    <td className="py-3 pr-4">
                      <Link href={`/projects/${p.projectId}`} className="font-medium text-ink hover:text-brand-ink hover:underline">
                        {p.projectCode} · {p.projectName}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-ink-2">
                      {p.sitesNotReported.length === 0 ? "All reported" : p.sitesNotReported.map((s) => s.name).join(", ")}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="figures">{formatCount(p.awaitingFirstCheck)}</span>
                      {p.checksOverdue > 0 ? (
                        <Badge variant="warning" className="ml-2">{formatCount(p.checksOverdue)} escalated</Badge>
                      ) : null}
                    </td>
                    <td className="figures py-3 pr-4">{formatCount(p.changesRequested)}</td>
                    <td className="figures py-3 pr-4">{formatCount(p.openBlockers)}</td>
                    <td className="figures py-3">
                      {p.currency} {p.spent} / {p.allocated}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
