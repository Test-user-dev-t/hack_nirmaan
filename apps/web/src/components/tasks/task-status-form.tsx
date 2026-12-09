"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { Field } from "@/components/projects/form-parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { TASK_STATUSES, type TaskDto, type TaskStatusInput } from "@/lib/api-types/tasks";
import { EMPTY_FORM_STATE, toFormState } from "@/lib/form-state";
import { readTaskStatusForm, STATUS_LABELS } from "./task-form-data";

export function TaskStatusForm({ task, onUpdated, onMarkingDone }: {
  task: TaskDto;
  onUpdated: (task: TaskDto) => void;
  onMarkingDone: () => void;
}) {
  const idPrefix = useId();
  const [state, setState] = useState(EMPTY_FORM_STATE);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const input = readTaskStatusForm(new FormData(form));
    if (!input.success) {
      setState({ ok: false, message: "Choose a status.", fieldErrors: { status: "Choose a status." } });
      return;
    }

    const body: TaskStatusInput = input.data;
    setState(EMPTY_FORM_STATE);
    startTransition(async () => {
      if (body.status === "DONE") onMarkingDone();
      try {
        const updated = await apiPost<TaskDto>(`/api/tasks/${encodeURIComponent(task.id)}/status`, body);
        const note = form.elements.namedItem("note");
        if (note instanceof HTMLTextAreaElement) note.value = "";
        onUpdated(updated);
        toast.success("Task status updated.");
      } catch (error) {
        setState(error instanceof ApiRequestError && error.code !== "internal_error"
          ? toFormState(error)
          : { ...EMPTY_FORM_STATE, message: "Could not update the task. Please try again." });
      }
    });
  }

  return (
    <details className="rounded-lg border border-stone-200 bg-stone-50 px-3">
      <summary className="min-h-10 cursor-pointer py-2.5 text-sm font-medium text-emerald-950">
        Update status<span className="sr-only"> for {task.title}</span>
      </summary>
      <form onSubmit={submit} className="space-y-3 pb-3">
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <legend className="sr-only">Status update for {task.title}</legend>
          <Field idPrefix={idPrefix} name="status" label="Status" state={state}>
            {(props) => (
              <NativeSelect {...props} key={task.status} defaultValue={task.status} required>
                {TASK_STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Field idPrefix={idPrefix} name="note" label="Note (optional)" state={state}>
            {(props) => <Textarea {...props} rows={2} />}
          </Field>
        </fieldset>
        {state.message ? <Alert variant="error" role="alert">{state.message}</Alert> : null}
        <Button type="submit" variant="outline" loading={pending}>{pending ? "Saving…" : "Save status"}</Button>
      </form>
    </details>
  );
}
