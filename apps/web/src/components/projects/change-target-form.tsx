"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { changeTargetAction } from "@/lib/project-actions";
import { ActionForm, Field } from "./form-parts";

interface ChangeTargetFormProps {
  projectId: string;
  kpiId: string;
  currentTarget: string;
  currentDeadline: string;
}

export function ChangeTargetForm({
  projectId,
  kpiId,
  currentTarget,
  currentDeadline,
}: ChangeTargetFormProps) {
  const id = `target-${kpiId}`;
  return (
    <ActionForm
      action={changeTargetAction.bind(null, projectId, kpiId)}
      submitLabel="Save new target"
      footer="inline"
    >
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field idPrefix={id} name="targetValue" label="New target" state={state}>
              {(props) => (
                <Input key={currentTarget} {...props} required inputMode="decimal" defaultValue={currentTarget} />
              )}
            </Field>
            <Field idPrefix={id} name="deadline" label="Deadline" state={state}>
              {(props) => (
                <Input key={currentDeadline} {...props} type="date" required defaultValue={currentDeadline} />
              )}
            </Field>
          </div>
          <Field idPrefix={id} name="reason" label="Reason for the change" state={state} hint="Required. It is kept in the history.">
            {(props) => <Textarea {...props} required maxLength={500} />}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
