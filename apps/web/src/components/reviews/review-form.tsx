"use client";

import { ActionForm, Field } from "@/components/projects/form-parts";
import { Textarea } from "@/components/ui/textarea";
import { reviewAction } from "@/lib/review-actions";

export function ReviewForm({ submissionId }: { submissionId: string }) {
  return (
    <ActionForm action={reviewAction.bind(null, submissionId)} submitLabel="Save decision">
      {(state) => (
        <>
          <fieldset className="space-y-2" aria-describedby={state.fieldErrors.decision ? "decision-error" : undefined}>
            <legend className="text-sm font-medium text-foreground">Decision</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card p-3 text-sm transition-colors hover:bg-muted has-[:checked]:border-ring has-[:checked]:bg-primary-muted">
                <input
                  type="radio"
                  name="decision"
                  value="APPROVED"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  required
                />
                <span className="font-medium text-foreground">Approve for donor report</span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card p-3 text-sm transition-colors hover:bg-muted has-[:checked]:border-warning-text has-[:checked]:bg-warning-muted">
                <input
                  type="radio"
                  name="decision"
                  value="CHANGES_REQUESTED"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="font-medium text-foreground">Request correction</span>
              </label>
            </div>
            {state.fieldErrors.decision ? (
              <p id="decision-error" className="text-sm text-destructive">{state.fieldErrors.decision}</p>
            ) : null}
          </fieldset>
          <Field idPrefix="review" name="comment" label="Comment (required when requesting a correction)" state={state}>
            {(props) => <Textarea {...props} maxLength={2000} />}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
