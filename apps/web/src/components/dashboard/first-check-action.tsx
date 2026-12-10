"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDate, type CheckQueueItem, type SubmissionDetail } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

type Decision = "PASSED" | "CHANGES_REQUESTED";

export function FirstCheckAction({ item, onDone }: { item: CheckQueueItem; onDone: () => void }) {
  const router = useRouter();
  const href = `/projects/${encodeURIComponent(item.projectId)}/submissions/${encodeURIComponent(item.submissionId)}`;
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    apiGet<{ submission: SubmissionDetail }>(`/api${href}`)
      .then(({ submission }) => { if (current) setDetail(submission); })
      .catch(() => { if (current) setLoadFailed(true); });
    return () => { current = false; };
  }, [href, attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || saving || !detail) return;
    setError(null);
    setSaving(true);
    try {
      await apiPost(`/api/submissions/${encodeURIComponent(item.submissionId)}/checks`, {
        decision,
        comment: note.trim() || null,
      });
      toast.success(decision === "PASSED" ? "First check saved. The update is ready for final review." : "Update returned for changes.");
      onDone();
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not save the check. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loadFailed) return (
    <Alert variant="error" role="alert" title="Could not load this update">
      <Button variant="outline" onClick={() => { setLoadFailed(false); setAttempt((value) => value + 1); }}>Try again</Button>
    </Alert>
  );
  if (!detail) return <p role="status" className="text-sm text-slate-600">Loading update…</p>;

  return (
    <div className="space-y-4 text-sm text-slate-700">
      <p>{item.submittedByName} sent this update on {formatDate(item.submittedAt)}.</p>
      <p>Reporting period {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}</p>
      {detail.notes ? <p className="whitespace-pre-wrap break-words">{detail.notes}</p> : null}
      {detail.values.length > 0 ? (
        <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 px-3">
          {detail.values.map((value) => (
            <div className="flex flex-wrap justify-between gap-x-3 py-2" key={`${value.kpiName}:${value.siteName}`}>
              <dt>{value.kpiName}{value.siteName ? ` · ${value.siteName}` : ""}</dt>
              <dd className="font-semibold tabular-nums">{value.value} {value.unit}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <Link href={href} className="inline-flex min-h-10 items-center rounded text-indigo-700 underline underline-offset-4">Open full update and evidence</Link>

      <form className="space-y-4 border-t border-slate-200 pt-4" onSubmit={submit}>
        <fieldset className="space-y-1" disabled={saving}>
          <legend className="font-semibold text-slate-900">First-check decision</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="decision" checked={decision === "PASSED"} onChange={() => setDecision("PASSED")} required />
            Pass to final review
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="decision" checked={decision === "CHANGES_REQUESTED"} onChange={() => setDecision("CHANGES_REQUESTED")} required />
            Request changes
          </label>
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="dashboard-check-note">Note {decision === "CHANGES_REQUESTED" ? "(required)" : "(optional)"}</Label>
          <Textarea id="dashboard-check-note" rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} required={decision === "CHANGES_REQUESTED"} />
        </div>
        {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
        <Button type="submit" loading={saving}>Save first check</Button>
      </form>
    </div>
  );
}
