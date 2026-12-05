"use client";

import { Textarea } from "@/components/ui/textarea";
import { reviewAction } from "@/lib/review-actions";
import { ActionForm, Field } from "@/components/projects/form-parts";

export function ReviewForm({ submissionId }: { submissionId: string }) {
  return (
    <ActionForm action={reviewAction.bind(null, submissionId)} submitLabel="Save decision">
      {(state) => (
        <>
          <fieldset className="space-y-2" aria-describedby={state.fieldErrors.decision ? "decision-error" : undefined}>
            <legend className="text-sm font-medium text-slate-800">Decision</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="decision" value="APPROVED" className="h-4 w-4 accent-indigo-700" defaultChecked />
              Approve: the numbers and evidence are correct
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="decision" value="CHANGES_REQUESTED" className="h-4 w-4 accent-indigo-700" />
              Request changes: ops must send a correction
            </label>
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
