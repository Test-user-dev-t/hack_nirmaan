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
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";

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

function useActionForm(action: FormAction) {
  const [state, formAction, pending] = useActionState(action, EMPTY_FORM_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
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
      // Reload the server-rendered data so the new entry appears (inside a transition; see Task I).
      startTransition(() => router.refresh());
      // Move focus to the confirmation banner so keyboard and screen-reader users know it saved.
      if (state.message) statusRef.current?.focus();
      return;
    }
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    if (invalid) {
      invalid.focus();
    } else if (state.message) {
      statusRef.current?.focus();
    }
  }, [state, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    // Submitting by hand stops React from clearing the form when the API reports an error.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return { state, formAction, pending, leaving, formRef, statusRef, handleSubmit };
}

function FormStatusMessage({
  state,
  statusRef,
}: {
  state: FormState;
  statusRef: React.RefObject<HTMLDivElement | null>;
}) {
  if (!state.message) return null;
  return (
    <div ref={statusRef} tabIndex={-1} aria-live="polite" className="focus:outline-none">
      <Alert variant={state.ok ? "success" : "error"} role={state.ok ? "status" : "alert"}>
        {state.message}
      </Alert>
    </div>
  );
}

interface ActionFormProps {
  action: FormAction;
  submitLabel: string;
  /** "flush" matches a parent Card's footer strip; "inline" fits inside nested panels/details. */
  footer?: "flush" | "inline";
  children: (state: FormState) => ReactNode;
}

/** Form that saves through the API. Typed values are kept on error and cleared on success. */
export function ActionForm({ action, submitLabel, footer = "flush", children }: ActionFormProps) {
  const { state, formAction, pending, leaving, formRef, statusRef, handleSubmit } = useActionForm(action);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
    >
      {children(state)}
      <FormStatusMessage state={state} statusRef={statusRef} />
      <div
        className={
          footer === "flush"
            ? "-mx-5 -mb-5 flex items-center gap-2 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-5 py-3"
            : "flex items-center gap-2 border-t border-slate-200 pt-3"
        }
      >
        <Button type="submit" disabled={pending || leaving}>
          {pending || leaving ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}

interface CardActionFormProps {
  id?: string;
  title?: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  contentClassName?: string;
  children: (state: FormState) => ReactNode;
}

/** Standalone Card form with header, body, live status alert, and CardFooter action strip. */
export function CardActionForm({
  id,
  title,
  description,
  action,
  submitLabel,
  contentClassName,
  children,
}: CardActionFormProps) {
  const { state, formAction, pending, leaving, formRef, statusRef, handleSubmit } = useActionForm(action);

  return (
    <Card id={id}>
      {title ? (
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
      ) : null}
      <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate>
        <CardContent className={cn("space-y-4", !title && "pt-6", contentClassName)}>
          {children(state)}
          <FormStatusMessage state={state} statusRef={statusRef} />
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={pending || leaving}>
            {pending || leaving ? "Saving..." : submitLabel}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
