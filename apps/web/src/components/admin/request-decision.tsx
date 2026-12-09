"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { AdminDialog } from "./admin-dialog";
import { AdminFormError } from "./admin-form-error";
import { RequestDetails, requestTitle, type AdminRequest } from "./request-details";
import type { AccountRequestDto, ChangeRequestDto } from "./request-types";
import { TemporaryPassword } from "./temporary-password";

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"], "Choose a decision."),
  note: z.string().trim().min(1, "Enter a decision note."),
});

export function RequestDecision({
  item,
  onSaved,
  onClose,
}: {
  item: AdminRequest;
  onSaved: (updated: AdminRequest) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [password, setPassword] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, close: () => void) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const result = decisionSchema.safeParse({ decision: form.get("decision"), note: form.get("note") });
    setError(null);
    setFields({});
    if (!result.success) {
      setFields(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }

    setBusy(true);
    try {
      const id = encodeURIComponent(item.id);
      if ("fullName" in item) {
        const { temporaryPassword, ...updated } = await apiPost<AccountRequestDto & { temporaryPassword?: string }>(
          `/api/account-requests/${id}/decision`,
          result.data,
        );
        onSaved(updated);
        if (result.data.decision === "APPROVED" && temporaryPassword) {
          setPassword(temporaryPassword);
          return;
        }
      } else {
        const updated = await apiPost<ChangeRequestDto>(`/api/requests/${id}/decision`, result.data);
        onSaved(updated);
      }
      close();
    } catch (error) {
      setError(error);
      if (error instanceof ApiRequestError) setFields(error.fieldErrors);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog
      title={password ? "Field account approved" : `Review request for ${requestTitle(item)}`}
      busy={busy}
      onClose={onClose}
    >
      {(close) => password ? (
        <TemporaryPassword password={password} onDone={close} />
      ) : (
        <form onSubmit={(event) => void submit(event, close)} className="space-y-4">
          <RequestDetails item={item} />
          <AdminFormError error={error} />
          <fieldset className="space-y-2" aria-describedby={fields.decision ? "decision-error" : undefined}>
            <legend className="text-sm font-medium">Decision</legend>
            <div className="flex flex-wrap gap-2">
              <Label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3">
                <input className="accent-indigo-600" name="decision" type="radio" value="APPROVED" required />
                Approve
              </Label>
              <Label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3">
                <input className="accent-indigo-600" name="decision" type="radio" value="REJECTED" required />
                Reject
              </Label>
            </div>
            {fields.decision && <p id="decision-error" className="text-xs text-red-700">{fields.decision}</p>}
          </fieldset>
          <LabelledField id="decision-note" label="Decision note" error={fields.note}>
            {(props) => <Textarea {...props} name="note" rows={3} required />}
          </LabelledField>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
            <Button type="submit" loading={busy}>Save decision</Button>
          </div>
        </form>
      )}
    </AdminDialog>
  );
}
