"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ACTIVITY_STATES, ACTIVITY_STATE_LABELS, type ActivityState, type SubmissionFormContext } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import {
  buildPayload,
  initialDraft,
  toFieldErrors,
  validateDraft,
  type PhotoDraft,
  type SubmissionDraft,
} from "@/lib/submission-form";
import { uploadPhoto } from "@/lib/upload-photo";
import { LabelledField } from "./labelled-field";
import { PhotoFields } from "./photo-fields";
import { ValueFields } from "./value-fields";

export function SubmissionForm({ projectId, context }: { projectId: string; context: SubmissionFormContext }) {
  const router = useRouter();
  const [draft, setDraft] = useState<SubmissionDraft>(() => initialDraft(context));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [failedAttempts]);

  const update = (changes: Partial<SubmissionDraft>) => setDraft((old) => ({ ...old, ...changes }));

  function fail(fieldErrors: Record<string, string>, text: string): void {
    setErrors(fieldErrors);
    setMessage(text);
    setSaving(false);
    setFailedAttempts((count) => count + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const problems = validateDraft(draft, context);
    if (Object.keys(problems).length > 0) {
      fail(problems, problems[""] ?? "Please fix the highlighted fields.");
      return;
    }
    setErrors({});
    setMessage("");
    setSaving(true);

    const photos: PhotoDraft[] = [...draft.photos];
    const { valueKeys, activityIds } = buildPayload(draft, context);
    try {
      for (const [index, photo] of photos.entries()) {
        if (!photo.blobName) photos[index] = { ...photo, blobName: await uploadPhoto(photo.file) };
      }
      update({ photos });
      const { payload } = buildPayload({ ...draft, photos }, context);
      const path = `/api/projects/${encodeURIComponent(projectId)}/submissions`;
      const { id } = await apiPost<{ id: string }>(path, payload);
      router.push(`/projects/${projectId}/submissions/${id}`);
      router.refresh();
    } catch (error) {
      // A rejected photo is deleted by the API, so upload every file again on the next try.
      update({ photos: draft.photos.map((photo) => ({ ...photo, blobName: undefined })) });
      if (error instanceof ApiRequestError) {
        fail(toFieldErrors(error.fieldErrors, valueKeys, activityIds), error.message);
      } else {
        fail({}, "Could not save. Check your connection and try again.");
      }
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate method="post">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-base font-semibold">Reporting period</legend>
        {(["periodStart", "periodEnd"] as const).map((name) => (
          <LabelledField key={name} id={name} label={name === "periodStart" ? "Period start" : "Period end"} error={errors[name]}>
            {(props) => (
              <Input
                {...props}
                type="date"
                required
                max={context.today}
                value={draft[name]}
                onChange={(event) => update({ [name]: event.target.value })}
              />
            )}
          </LabelledField>
        ))}
      </fieldset>

      <ValueFields
        context={context}
        values={draft.values}
        errors={errors}
        onChange={(key, value) => update({ values: { ...draft.values, [key]: value } })}
      />

      <div className="space-y-3">
        <h3 className="text-base font-semibold">Activity status</h3>
        {context.activities.length === 0 ? <p className="text-sm text-slate-600">This project has no activities yet.</p> : null}
        {context.activities.map((activity) => {
          const row = draft.activities[activity.id] ?? { state: "" as const, note: "" };
          const set = (changes: Partial<typeof row>) =>
            update({ activities: { ...draft.activities, [activity.id]: { ...row, ...changes } } });
          return (
            <fieldset key={activity.id} className="grid gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-2">
              <legend className="px-1 text-sm font-medium">
                {activity.title}
                {activity.siteName ? ` (${activity.siteName})` : ""}
              </legend>
              <LabelledField id={`state-${activity.id}`} label="Status" hint={activity.milestoneTitle} error={errors[`state:${activity.id}`]}>
                {(props) => (
                  <NativeSelect {...props} value={row.state} onChange={(event) => set({ state: event.target.value as ActivityState | "" })}>
                    <option value="">No update</option>
                    {ACTIVITY_STATES.map((state) => (
                      <option key={state} value={state}>
                        {ACTIVITY_STATE_LABELS[state]}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </LabelledField>
              <LabelledField id={`note-${activity.id}`} label="Activity note (optional)" error={errors[`note:${activity.id}`]}>
                {(props) => <Input {...props} maxLength={1000} value={row.note} onChange={(event) => set({ note: event.target.value })} />}
              </LabelledField>
            </fieldset>
          );
        })}
        {errors.activities ? <p className="text-sm text-red-700">{errors.activities}</p> : null}
      </div>

      <LabelledField id="notes" label="Notes (optional)" error={errors.notes}>
        {(props) => <Textarea {...props} maxLength={4000} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} />}
      </LabelledField>

      <PhotoFields
        photos={draft.photos}
        error={errors.evidence}
        onChange={(photos) => update({ photos })}
        onError={(problem) => setErrors((old) => ({ ...old, evidence: problem }))}
      />

      {message ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {message}
        </p>
      ) : null}
      <p className="text-sm text-slate-600">A submission cannot be edited afterwards. You can send a correction.</p>
      <Button type="submit" disabled={saving}>
        {saving ? "Submitting..." : context.correcting ? "Submit correction" : "Submit progress"}
      </Button>
    </form>
  );
}
