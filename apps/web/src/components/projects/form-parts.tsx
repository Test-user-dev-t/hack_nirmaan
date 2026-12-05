"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/form-state";

export type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

export interface ControlProps {
  id: string;
  name: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

interface FieldProps {
  idPrefix: string;
  name: string;
  label: string;
  state: FormState;
  hint?: string;
  children: (props: ControlProps) => ReactNode;
}

/** A labelled control with an optional hint and a visible error message. */
export function Field({ idPrefix, name, label, state, hint, children }: FieldProps) {
  const id = `${idPrefix}-${name}`;
  const error = state.fieldErrors[name];
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface ActionFormProps {
  action: FormAction;
  submitLabel: string;
  children: (state: FormState) => ReactNode;
}

/** Form that saves through the API. Typed values are kept on error and cleared on success. */
export function ActionForm({ action, submitLabel, children }: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, EMPTY_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const leaving = Boolean(state.redirectTo);

  useEffect(() => {
    if (state.redirectTo) {
      router.push(state.redirectTo);
      router.refresh();
      return;
    }
    if (state.ok) {
      formRef.current?.reset();
      // Reload the server-rendered data so the new entry appears. Inside a transition, so the
      // refresh is not dropped while React is still settling the form's own state update.
      startTransition(() => router.refresh());
      return;
    }
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    // Submitting by hand stops React from clearing the form when the API reports an error.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
    >
      {children(state)}
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900"
              : "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          }
        >
          {state.message}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || leaving}>
        {pending || leaving ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
