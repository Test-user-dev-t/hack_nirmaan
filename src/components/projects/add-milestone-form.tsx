"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addMilestoneAction } from "@/modules/projects/actions";
import { ActionForm, Field } from "./form-parts";

export function AddMilestoneForm({ projectId }: { projectId: string }) {
  const id = "milestone";
  return (
    <ActionForm action={addMilestoneAction.bind(null, projectId)} submitLabel="Add milestone">
      {(state) => (
        <>
          <Field idPrefix={id} name="title" label="Title" state={state}>
            {(props) => <Input {...props} required maxLength={200} />}
          </Field>
          <Field idPrefix={id} name="targetDate" label="Due date" state={state}>
            {(props) => <Input {...props} type="date" required />}
          </Field>
          <Field idPrefix={id} name="description" label="Description (optional)" state={state}>
            {(props) => <Textarea {...props} maxLength={2000} />}
          </Field>
        </>
      )}
    </ActionForm>
  );
}
