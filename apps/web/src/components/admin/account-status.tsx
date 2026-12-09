"use client";

import { useState, type FormEvent } from "react";
import { disableUserSchema } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { AdminDialog } from "./admin-dialog";
import { AdminFormError } from "./admin-form-error";
import type { AdminAccount } from "./accounts-data";

export type AccountAction = "deactivate" | "reactivate" | "delete";

const labels = {
  deactivate: {
    title: "Deactivate account",
    description: "This ends access immediately. You can reactivate the account from the inactive list.",
    success: "Account deactivated.",
  },
  reactivate: {
    title: "Reactivate account",
    description: "This restores sign-in and returns the account to the active list.",
    success: "Account reactivated.",
  },
  delete: {
    title: "Delete account",
    description: "This ends access and hides the account from the default list. Its history is kept.",
    success: "Account removed from the active list.",
  },
};

export function AccountStatus({
  account,
  action,
  onSaved,
  onClose,
}: {
  account: AdminAccount;
  action: AccountAction;
  onSaved: (id: string, disabledAt: string | null, message: string) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [reasonError, setReasonError] = useState<string>();
  const enabling = action === "reactivate";
  const { title, description, success } = labels[action];

  async function submit(event: FormEvent<HTMLFormElement>, closeThen: (onClosed: () => void) => void) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setReasonError(undefined);

    const form = new FormData(event.currentTarget);
    const payload = disableUserSchema.safeParse({ reason: form.get("reason") });
    if (!enabling && !payload.success) {
      setReasonError(payload.error.issues[0]?.message);
      return;
    }

    setBusy(true);
    try {
      const result = await apiPost<{ id: string; disabledAt: string | null }>(
        `/api/people/${encodeURIComponent(account.id)}/${enabling ? "enable" : "disable"}`,
        payload.data ?? {},
      );
      closeThen(() => onSaved(result.id, result.disabledAt, success));
    } catch (error) {
      setError(error);
      if (error instanceof ApiRequestError) setReasonError(error.fieldErrors.reason);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={title} description={description} busy={busy} onClose={onClose}>
      {(close, closeThen) => (
        <form className="space-y-4" onSubmit={(event) => void submit(event, closeThen)}>
          <p className="break-words text-sm font-medium">{account.name} · {account.email}</p>
          <AdminFormError error={error} />
          {!enabling && (
            <LabelledField id="account-status-reason" label="Reason" error={reasonError}>
              {(props) => <Textarea {...props} name="reason" required maxLength={500} rows={3} />}
            </LabelledField>
          )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" variant={enabling ? "default" : "destructive"} loading={busy}>{title}</Button>
        </div>
      </form>
      )}
    </AdminDialog>
  );
}
