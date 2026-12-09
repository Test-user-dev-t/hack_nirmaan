"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { fieldBlockerSchema } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { useOnline } from "./field-data";
import { newFieldId } from "./field-draft";
import { FieldCard, fieldControl, fieldErrorMessage, fieldPrimary } from "./field-ui";

export function RaiseBlocker({ activityId, onSaved }: { activityId?: string; onSaved?: () => void }) {
  const id = useId();
  const online = useOnline();
  const attempt = useRef<{ clientId: string; body: string }>(null);
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaved(false);
    setError(null);
    const clientId = attempt.current?.body === body ? attempt.current.clientId : newFieldId();
    const parsed = fieldBlockerSchema.safeParse({ body, activityId, clientId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your message.");
      return;
    }
    attempt.current = { clientId, body };
    setSaving(true);
    try {
      await apiPost("/api/field/blockers", parsed.data);
      setBody("");
      setSaved(true);
      attempt.current = null;
      onSaved?.();
    } catch (error) {
      setError(fieldErrorMessage(error, "Could not send the blocker. Try again when you're connected."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FieldCard>
      <form method="post" className="space-y-2" onSubmit={submit}>
        <Label htmlFor={id}>What is blocking the work?</Label>
        <Textarea className={fieldControl} id={id} required maxLength={1000} value={body} disabled={saving}
          aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => { setBody(event.target.value); setError(null); }} />
        {error ? <Alert id={`${id}-error`} variant="error" role="alert">{error}</Alert> : null}
        {saved ? <Alert variant="success" role="status">Blocker sent to Operations.</Alert> : null}
        <Button type="submit" className={fieldPrimary} loading={saving} disabled={online === false}>Report blocker</Button>
      </form>
    </FieldCard>
  );
}
