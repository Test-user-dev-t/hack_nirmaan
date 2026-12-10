"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ACTIVITY_STATE_LABELS, formatDate, submissionCheckSchema, type CheckQueueItem, type SubmissionDetail } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";

function CheckForm({ item, onClose, onSaved }: { item: CheckQueueItem; onClose: () => void; onSaved: () => void }) {
  const [detail, setDetail] = useState<SubmissionDetail>();
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<"PASSED" | "CHANGES_REQUESTED" | "">("");
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const submission = `/projects/${item.projectId}/submissions/${item.submissionId}`;

  useEffect(() => {
    let active = true;
    apiGet<{ submission: SubmissionDetail }>(`/api${submission}`).then(({ submission }) => {
      if (active) setDetail(submission);
    }).catch((problem: unknown) => {
      if (active) setError(problem instanceof ApiRequestError ? problem.message : "Could not load this update.");
    });
    return () => { active = false; };
  }, [submission, attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = submissionCheckSchema.safeParse({ decision, comment: comment || undefined });
    if (!check.success) {
      setError(decision ? check.error.issues[0]?.message ?? "Check the highlighted fields." : "Choose a decision.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiPost(`/api/submissions/${item.submissionId}/checks`, check.data);
      toast.success(decision === "PASSED" ? "First check passed. The update is ready for final review." : "Changes requested from the field coordinator.");
      onSaved();
    } catch (problem) {
      setError(problem instanceof ApiRequestError ? problem.message : "Could not save the check. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!detail) return error ? (
    <div className="space-y-3">
      <Alert variant="error" role="alert">{error}</Alert>
      <Button type="button" variant="outline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Try again</Button>
    </div>
  ) : <p role="status" className="text-sm text-slate-600">Loading field update…</p>;

  return (
    <div className="space-y-4 text-sm">
      {detail.notes ? <p className="whitespace-pre-wrap break-words">{detail.notes}</p> : <p className="text-slate-600">No coordinator notes.</p>}
      {detail.values.length > 0 ? (
        <div className="space-y-1">
          <h3 className="font-semibold">Reported figures</h3>
          <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200">
            {detail.values.map((row, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                <span>{row.kpiName}{row.siteName ? ` · ${row.siteName}` : ""}</span>
                <strong>{row.value} {row.unit}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {detail.activities.length > 0 ? (
        <div className="space-y-1">
          <h3 className="font-semibold">Activity updates</h3>
          <ul className="list-disc space-y-1 pl-5">
            {detail.activities.map((row, index) => <li key={index}>{row.title} · {ACTIVITY_STATE_LABELS[row.state]}{row.note ? ` · ${row.note}` : ""}</li>)}
          </ul>
        </div>
      ) : null}
      {detail.evidence.length > 0 ? (
        <div className="space-y-1">
          <h3 className="font-semibold">Photos</h3>
          <ul className="list-disc space-y-1 pl-5">
            {detail.evidence.map((photo) => (
              <li key={photo.id} className="break-words">
                <a href={photo.readUrl} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline">
                  {photo.fileName} (new tab)
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link href={submission} className="inline-flex min-h-11 items-center font-medium text-blue-700 underline">Open full update</Link>
      <form onSubmit={save} className="space-y-4 border-t border-stone-200 pt-4">
        <fieldset className="space-y-2">
          <legend className="font-medium">First-check decision</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 p-3">
              <input type="radio" name="check-decision" checked={decision === "PASSED"} onChange={() => setDecision("PASSED")} />
              Pass first check
            </label>
            <label className="flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 p-3">
              <input type="radio" name="check-decision" checked={decision === "CHANGES_REQUESTED"} onChange={() => setDecision("CHANGES_REQUESTED")} />
              Request changes
            </label>
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="ops-check-comment">Reviewer note {decision === "CHANGES_REQUESTED" ? "(required)" : "(optional)"}</Label>
          <Textarea id="ops-check-comment" rows={3} value={comment} onChange={(event) => setComment(event.target.value)}
            required={decision === "CHANGES_REQUESTED"} />
        </div>
        {error ? <Alert role="alert" variant="error">{error}</Alert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" loading={saving}>Save check</Button>
        </div>
      </form>
    </div>
  );
}

export function FirstCheck({ item, onClose, onSaved }: { item: CheckQueueItem | null; onClose: () => void; onSaved: () => void }) {
  return (
    <Drawer open={item !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      {item ? (
        <DrawerContent title={`First check · ${item.siteName ?? item.projectCode}`}
          description={`${item.projectName} · ${item.submittedByName} · ${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`}>
          <CheckForm key={item.submissionId} item={item} onClose={onClose} onSaved={onSaved} />
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}
