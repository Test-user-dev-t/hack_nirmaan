"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ACTIVITY_STATES, ACTIVITY_STATE_LABELS, type ActivityState, type SubmissionFormContext } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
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

function StepHeading({ step, title }: { step: number; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 tabular-nums">
        {step}
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    </div>
  );
}

export function SubmissionForm({ projectId, context }: { projectId: string; context: SubmissionFormContext }) {
  const router = useRouter();
  const [draft, setDraft] = useState<SubmissionDraft>(() => initialDraft(context));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (failedAttempts === 0) return;
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    if (invalid) invalid.focus();
    else errorRef.current?.focus();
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
      <fieldset className="space-y-3 border-b border-slate-100 pb-6">
        <legend className="sr-only">1 Reporting period</legend>
        <StepHeading step={1} title="Reporting period" />
        <div className="grid gap-4 sm:grid-cols-2">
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
        </div>
      </fieldset>

      <section className="space-y-3 border-b border-slate-100 pb-6">
        <StepHeading step={2} title="KPI values" />
        <ValueFields
          hideHeading
          context={context}
          values={draft.values}
          errors={errors}
          onChange={(key, value) => update({ values: { ...draft.values, [key]: value } })}
        />
      </section>

      <section className="space-y-3 border-b border-slate-100 pb-6">
        <StepHeading step={3} title="Activity status" />
        {context.activities.length === 0 ? <p className="text-sm text-slate-600">This project has no activities yet.</p> : null}
        {context.activities.map((activity) => {
          const row = draft.activities[activity.id] ?? { state: "" as const, note: "" };
          const set = (changes: Partial<typeof row>) =>
            update({ activities: { ...draft.activities, [activity.id]: { ...row, ...changes } } });
          return (
            <fieldset key={activity.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
              <legend className="px-1.5 text-sm font-semibold text-slate-900">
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
        {errors.activities ? (
          <Alert variant="error" role="alert">
            {errors.activities}
          </Alert>
        ) : null}
      </section>

      <section className="space-y-4">
        <StepHeading step={4} title="Notes and photos" />
        <LabelledField id="notes" label="Notes (optional)" error={errors.notes}>
          {(props) => <Textarea {...props} maxLength={4000} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} />}
        </LabelledField>

        <PhotoFields
          photos={draft.photos}
          error={errors.evidence}
          onChange={(photos) => update({ photos })}
          onError={(problem) => setErrors((old) => ({ ...old, evidence: problem }))}
        />
      </section>

      <div ref={errorRef} tabIndex={-1} aria-live="polite" className="focus:outline-none">
        {message ? (
          <Alert variant="error" role="alert">
            {message}
          </Alert>
        ) : null}
      </div>

      <div className="-mx-5 -mb-5 flex flex-wrap items-center gap-4 rounded-b-xl border-t border-slate-200 bg-slate-50/60 px-5 py-4">
        <Button type="submit" disabled={saving}>
          {saving ? "Submitting..." : context.correcting ? "Submit correction" : "Submit progress"}
        </Button>
        <p className="text-sm text-slate-600">A submission cannot be edited afterwards. You can send a correction.</p>
      </div>
    </form>
  );
}
