"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Field } from "@/components/projects/form-parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { EMPTY_FORM_STATE } from "@/lib/form-state";
import { reviewAction } from "@/lib/review-actions";

/**
 * The decision for the update open in the review queue. After saving it moves straight on
 * to the next update waiting (or to the empty queue), so a reviewer can work through the list.
 */
export function QueueDecision({
  submissionId,
  nextHref,
  remainingAfter,
}: {
  submissionId: string;
  nextHref: string;
  remainingAfter: number;
}) {
  const [state, formAction, pending] = useActionState(reviewAction.bind(null, submissionId), EMPTY_FORM_STATE);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const firstChoiceRef = useRef<HTMLInputElement>(null);
  const savingRef = useRef(false);
  const [choice, setChoice] = useState<"APPROVED" | "CHANGES_REQUESTED" | null>(null);
  const [missingChoice, setMissingChoice] = useState(false);

  useEffect(() => {
    if (state.ok) {
      toast.success(
        "Decision saved",
        remainingAfter > 0 ? `${remainingAfter} still waiting in this view.` : "That was the last update in this view."
      );
      router.push(nextHref);
      return;
    }
    savingRef.current = false;
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    if (invalid) invalid.focus();
    else if (state.message) errorRef.current?.focus();
  }, [state, router, nextHref, remainingAfter]);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (savingRef.current || pending || state.ok) return;
    const data = new FormData(event.currentTarget);
    if (!data.get("decision")) {
      // Nothing is chosen for the reviewer: an approval must be a deliberate act.
      setMissingChoice(true);
      firstChoiceRef.current?.focus();
      return;
    }
    savingRef.current = true;
    startTransition(() => formAction(data));
  }

  const busy = pending || state.ok;
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-4" id="review-decision" aria-busy={busy}>
      <fieldset
        disabled={busy}
        className="space-y-2"
        aria-describedby={missingChoice ? "queue-decision-missing" : undefined}
        onChange={(event) => {
          const value = event.target instanceof HTMLInputElement ? event.target.value : "";
          if (value === "APPROVED" || value === "CHANGES_REQUESTED") setChoice(value);
          setMissingChoice(false);
        }}
      >
        <legend className="text-sm font-medium text-slate-800">Decision</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-emerald-500 has-[:checked]:bg-emerald-50/60">
            <input ref={firstChoiceRef} type="radio" name="decision" value="APPROVED" className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600" />
            <span>
              <span className="flex items-center gap-1.5 font-medium text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Accept for donor report
              </span>
              <span className="mt-0.5 block text-slate-600">The numbers and evidence are correct.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50/60">
            <input type="radio" name="decision" value="CHANGES_REQUESTED" className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600" />
            <span>
              <span className="flex items-center gap-1.5 font-medium text-slate-900">
                <RotateCcw className="h-4 w-4 text-amber-600" aria-hidden="true" />
                Ask for changes
              </span>
              <span className="mt-0.5 block text-slate-600">The field team must send a correction.</span>
            </span>
          </label>
        </div>
        {missingChoice ? (
          <p id="queue-decision-missing" className="text-sm font-medium text-red-700">
            Choose Accept for donor report or Ask for changes.
          </p>
        ) : null}
        {state.fieldErrors.decision ? <p className="text-sm text-red-700">{state.fieldErrors.decision}</p> : null}
      </fieldset>
      <Field idPrefix="queue-review" name="comment" label="Comment (required when requesting changes)" state={state}>
        {(props) => <Textarea {...props} maxLength={2000} rows={3} />}
      </Field>
      {state.message && !state.ok ? (
        <div ref={errorRef} tabIndex={-1} className="focus:outline-none">
          <Alert variant="error" role="alert">{state.message}</Alert>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          loading={busy}
          variant={choice === "CHANGES_REQUESTED" ? "outline" : "default"}
          className={choice === "CHANGES_REQUESTED" ? "border-amber-400 text-amber-800 hover:bg-amber-50" : undefined}
        >
          {busy ? "Saving..." : "Save decision"}
        </Button>
        <p className="text-xs text-slate-500">
          {remainingAfter > 0 ? "Then opens the next update in the queue." : "This is the last update waiting."}
        </p>
      </div>
    </form>
  );
}
