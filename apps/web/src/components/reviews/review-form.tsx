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
            <legend className="text-sm font-medium text-slate-800">Decision</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50/50">
                <input
                  type="radio"
                  name="decision"
                  value="APPROVED"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                  required
                />
                <span className="font-medium text-slate-800">Accept for donor report: the numbers and evidence are ready</span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:bg-slate-50 has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50/50">
                <input
                  type="radio"
                  name="decision"
                  value="CHANGES_REQUESTED"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                />
                <span className="font-medium text-slate-800">Request changes: ops must send a correction</span>
              </label>
            </div>
            {state.fieldErrors.decision ? (
              <p id="decision-error" className="text-sm text-red-700">{state.fieldErrors.decision}</p>
            ) : null}
          </fieldset>
          <Field idPrefix="review" name="comment" label="Comment (required when requesting changes)" state={state}>
            {(props) => <Textarea {...props} maxLength={2000} />}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
