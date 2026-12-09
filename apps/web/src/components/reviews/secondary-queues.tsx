"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileWarning, MapPin, Receipt, ShieldCheck } from "lucide-react";
import {
  formatAmount,
  formatDate,
  type CheckQueueItem,
  type ExpenseQueueItem,
} from "@nirman/shared";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

/** Interactive client view for Field First-Checks (escalated or ops-checked) inside /reviews. */
export function FieldChecksQueuePanel({ items }: { items: CheckQueueItem[] }) {
  const router = useRouter();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"PASSED" | "CHANGES_REQUESTED" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="No field updates waiting for first check"
        description="Escalated or site-submitted updates awaiting operational verification will appear here."
      />
    );
  }

  async function decide(submissionId: string, decision: "PASSED" | "CHANGES_REQUESTED"): Promise<void> {
    setError(null);
    if (decision === "CHANGES_REQUESTED" && !comment.trim()) {
      setError("Say what needs to change before sending back.");
      return;
    }
    setBusy(decision);
    try {
      await apiPost(`/api/submissions/${submissionId}/checks`, {
        decision,
        comment: comment.trim() || null,
      });
      toast.success(decision === "PASSED" ? "First check passed — forwarded to final review." : "Returned to field coordinator.");
      setActiveId(null);
      setComment("");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not record check.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const isOpen = activeId === item.submissionId;
        return (
          <li key={item.submissionId}>
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                        className="text-sm font-semibold text-slate-900 hover:text-indigo-700"
                      >
                        {item.projectCode} · {item.projectName}
                      </Link>
                      {item.escalated ? (
                        <Badge variant="warning">
                          <AlertTriangle aria-hidden="true" /> Escalated ({item.waitingDays}d)
                        </Badge>
                      ) : (
                        <Badge variant="outline">{item.waitingDays}d waiting</Badge>
                      )}
                      {item.siteName ? (
                        <Badge variant="secondary">
                          <MapPin aria-hidden="true" /> {item.siteName}
                        </Badge>
                      ) : null}
                      {item.isCorrection ? <Badge variant="info">Correction</Badge> : null}
                    </div>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Period {formatDate(item.periodStart)} to {formatDate(item.periodEnd)} · Submitted by{" "}
                      {item.submittedByName} on {formatDate(item.submittedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/projects/${item.projectId}/submissions/${item.submissionId}`}
                      className={buttonVariants({ size: "sm", variant: "outline" })}
                    >
                      Inspect details
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setActiveId(isOpen ? null : item.submissionId);
                        setError(null);
                      }}
                    >
                      <ShieldCheck aria-hidden="true" /> {isOpen ? "Close" : "Check"}
                    </Button>
                  </div>
                </div>

                {isOpen ? (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <div className="space-y-1">
                      <Label htmlFor={`fc-${item.submissionId}`}>First-check notes (required when requesting changes)</Label>
                      <Textarea
                        id={`fc-${item.submissionId}`}
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Confirm evidence quality & counts, or explain what to fix..."
                      />
                    </div>
                    {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy !== null}
                        loading={busy === "PASSED"}
                        onClick={() => void decide(item.submissionId, "PASSED")}
                      >
                        Pass to final review
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={busy !== null}
                        loading={busy === "CHANGES_REQUESTED"}
                        onClick={() => void decide(item.submissionId, "CHANGES_REQUESTED")}
                      >
                        Request changes
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

/** Interactive client view for Finance / Expense Bill Checks inside /reviews. */
export function ExpenseChecksQueuePanel({ items }: { items: ExpenseQueueItem[] }) {
  const router = useRouter();
  const [queryId, setQueryId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="No spending entries awaiting bill verification"
        description="Unchecked or queried expense rows across funded projects will appear here."
      />
    );
  }

  async function decide(row: ExpenseQueueItem, decision: "VERIFIED" | "QUERIED"): Promise<void> {
    setError(null);
    if (decision === "QUERIED" && !note.trim()) {
      setError("Say what is missing or incorrect on this bill.");
      return;
    }
    setBusyId(row.expenseId);
    try {
      await apiPost(`/api/projects/${row.projectId}/money/expenses/${row.expenseId}/checks`, {
        decision,
        note: note.trim() || null,
      });
      toast.success(decision === "VERIFIED" ? "Expense bill verified." : "Query logged on expense.");
      setQueryId(null);
      setNote("");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not record check.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="overflow-hidden">
      {error ? <p role="alert" className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs text-red-700">{error}</p> : null}
      <Table caption="Expenses needing bill check">
        <THead>
          <tr>
            <TH>Project & expense</TH>
            <TH>Category</TH>
            <TH className="hidden md:table-cell">Bill status</TH>
            <TH className={numeric}>Amount</TH>
            <TH className="text-right">Action</TH>
          </tr>
        </THead>
        <TBody>
          {items.map((row) => (
            <TR key={row.expenseId}>
              <TD>
                <Link href={`/projects/${row.projectId}?tab=funds`} className="font-medium text-slate-900 hover:text-indigo-700">
                  {row.projectCode} · {row.projectName}
                </Link>
                <p className="mt-0.5 text-xs text-slate-600">{row.description}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(row.spentOn)} · by {row.recordedByName}
                </p>
              </TD>
              <TD>{row.category}</TD>
              <TD className="hidden md:table-cell">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={row.hasBill ? "success" : "warning"}>
                    {row.hasBill ? "Bill attached" : "No bill file"}
                  </Badge>
                  <Badge variant={row.state === "queried" ? "danger" : "outline"}>
                    {row.state === "queried" ? "Queried" : "Unchecked"}
                  </Badge>
                </div>
              </TD>
              <TD className={numeric}>
                {row.currency} {formatAmount(row.amount)}
              </TD>
              <TD className="text-right">
                {queryId === row.expenseId ? (
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <Input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Missing GST / voucher?"
                      aria-label={`Query note for ${row.description}`}
                      className="w-44"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      loading={busyId === row.expenseId}
                      onClick={() => void decide(row, "QUERIED")}
                    >
                      Flag
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setQueryId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={busyId === row.expenseId}
                      onClick={() => void decide(row, "VERIFIED")}
                    >
                      <CheckCircle2 aria-hidden="true" /> Verify
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setQueryId(row.expenseId);
                        setNote("");
                        setError(null);
                      }}
                    >
                      <FileWarning aria-hidden="true" /> Query
                    </Button>
                  </div>
                )}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}
