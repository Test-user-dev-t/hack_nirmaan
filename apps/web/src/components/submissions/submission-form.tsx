"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Save } from "lucide-react";
import { ACTIVITY_STATES, ACTIVITY_STATE_LABELS, type ActivityState } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import {
  buildPayload,
  draftStorageKey,
  firstErrorStep,
  hasDraftContent,
  initialDraft,
  parseStoredDraft,
  serializeDraft,
  SUBMISSION_STEPS,
  toFieldErrors,
  validateDraft,
  validateStep,
  type PhotoDraft,
  type SubmissionDraft,
  type SubmissionStep,
} from "@/lib/submission-form";
import { uploadPhoto } from "@/lib/upload-photo";
import { cn } from "@/lib/utils";
import type { ReportingFormContext } from "./reporting-context";
import { LabelledField } from "./labelled-field";
import { PhotoFields } from "./photo-fields";
import { SubmissionSummary } from "./submission-summary";
import { ValueFields } from "./value-fields";

function StepBar({
  step,
  reachedStep,
  onSelect,
}: {
  step: SubmissionStep;
  reachedStep: SubmissionStep;
  onSelect: (target: SubmissionStep) => void;
}) {
  const current = SUBMISSION_STEPS[step - 1]!;
  return (
    <nav aria-label="Submission steps" className="space-y-3 border-b border-slate-100 pb-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-indigo-700 tabular-nums">
          Step {step} of {SUBMISSION_STEPS.length}
        </p>
        <p className="text-sm font-medium text-slate-700">{current.title}</p>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div
          className="motion-bar h-full rounded-full bg-indigo-600 transition-[width] duration-200"
          style={{ width: `${(step / SUBMISSION_STEPS.length) * 100}%` }}
        />
      </div>
      <ol className="flex flex-wrap gap-1.5 sm:grid sm:grid-cols-5 sm:gap-2">
        {SUBMISSION_STEPS.map((item) => {
          const active = item.number === step;
          const reachable = item.number <= reachedStep;
          return (
            <li key={item.number} className="min-w-0">
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                disabled={!reachable}
                onClick={() => onSelect(item.number)}
                className={cn(
                  "flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:min-h-10 sm:justify-start",
                  active
                    ? "border-indigo-600 bg-indigo-50 text-indigo-900"
                    : reachable
                      ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-500"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                    active ? "bg-indigo-600 text-white" : reachable ? "bg-slate-200 text-slate-800" : "bg-slate-100 text-slate-500"
                  )}
                >
                  <span className="sr-only">Step </span>
                  {item.number}
                </span>
                {/* The name comes from the visible text, so voice control users can say what they see. */}
                <span className="sr-only sm:not-sr-only sm:truncate">{item.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

/** Shows that typing is kept on this device, so a lost connection or closed tab loses nothing. */
function DraftStatus({ savedAt, hasPhotos, unavailable }: { savedAt: Date | null; hasPhotos: boolean; unavailable: boolean }) {
  if (unavailable) return <p role="status" className="text-sm text-amber-800">This browser could not save your draft. Keep this page open to keep your answers.</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5", savedAt ? "bg-emerald-50 text-emerald-800" : "bg-slate-100")}>
        {savedAt ? <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
        {savedAt ? `Draft saved on this device at ${TIME.format(savedAt)}` : "Your answers are saved on this device as you type"}
      </span>
      {hasPhotos ? <span>Photos are kept only until you leave this page.</span> : null}
    </p>
  );
}

/** 5-step guided progress submission form with local draft autosave. */
export function SubmissionForm({ projectId, userId, context }: { projectId: string; userId: string; context: ReportingFormContext }) {
  const router = useRouter();
  const storageKey = draftStorageKey(`${userId}:${projectId}`, context.correcting?.id);
  const [step, setStep] = useState<SubmissionStep>(1);
  const [reachedStep, setReachedStep] = useState<SubmissionStep>(1);
  const [draft, setDraft] = useState<SubmissionDraft>(() => initialDraft(context));
  const [restored, setRestored] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const restoredKey = useRef<string | null>(null);
  const didMountStep = useRef(false);
  const skipStepFocus = useRef(false);

  // A server refresh can update baselines while the user is still editing this draft.
  useEffect(() => {
    if (restoredKey.current === storageKey) return;
    restoredKey.current = storageKey;
    try {
      const saved = parseStoredDraft(window.localStorage.getItem(storageKey));
      if (saved) {
        const candidate: SubmissionDraft = { ...saved, photos: [] };
        if (hasDraftContent(candidate, context)) {
          setDraft(candidate);
          setRestored(true);
        }
      }
    } catch {
      // Ignore storage failures in private/restricted browsers.
    }
    setHydrated(true);
  }, [storageKey, context]);

  // Autosave values and notes (never photos) after hydration.
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (hasDraftContent(draft, context)) {
        window.localStorage.setItem(storageKey, serializeDraft(draft));
        setSavedAt(new Date());
      } else {
        window.localStorage.removeItem(storageKey);
        setSavedAt(null);
      }
    } catch {
      setDraftUnavailable(true);
    }
  }, [draft, hydrated, storageKey, context]);

  useEffect(() => {
    if (!didMountStep.current) {
      didMountStep.current = true;
      return;
    }
    if (skipStepFocus.current) {
      skipStepFocus.current = false;
      return;
    }
    // Show the step bar and the new step from the top (on phones Continue sits far below it),
    // then move keyboard and screen reader focus to the step heading.
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formRef.current?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    stepHeadingRef.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (failedAttempts === 0) return;
    const invalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    if (invalid) invalid.focus();
    else errorRef.current?.focus();
  }, [failedAttempts]);

  const update = (changes: Partial<SubmissionDraft>) => setDraft((old) => ({ ...old, ...changes }));

  function goToStep(target: SubmissionStep): void {
    setErrors({});
    setMessage("");
    setStep(target);
  }

  function fail(fieldErrors: Record<string, string>, text: string, errorStep?: SubmissionStep | null): void {
    setErrors(fieldErrors);
    setMessage(text);
    setSaving(false);
    if (errorStep && errorStep !== step) {
      skipStepFocus.current = true;
      setStep(errorStep);
    }
    setFailedAttempts((count) => count + 1);
  }

  function handleContinue(): void {
    const problems = validateStep(step, draft, context);
    if (Object.keys(problems).length > 0) {
      fail(problems, problems.values ?? problems.activities ?? problems[""] ?? "Please fix the highlighted fields.");
      return;
    }
    const next = Math.min(5, step + 1) as SubmissionStep;
    setReachedStep((prev) => (next > prev ? next : prev));
    goToStep(next);
  }

  function handleBack(): void {
    if (step <= 1 || saving) return;
    goToStep((step - 1) as SubmissionStep);
  }

  function discardDraft(): void {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors.
    }
    setDraft(initialDraft(context));
    setRestored(false);
    setErrors({});
    setMessage("");
    setStep(1);
    setReachedStep(1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (step < 5) {
      handleContinue();
      return;
    }
    const problems = validateDraft(draft, context);
    if (Object.keys(problems).length > 0) {
      fail(
        problems,
        problems.values ?? problems.activities ?? problems[""] ?? "Please fix the highlighted fields.",
        firstErrorStep(problems)
      );
      return;
    }
    setErrors({});
    setMessage("");
    setSaving(true);

    const photos: PhotoDraft[] = [...draft.photos];
    const { valueKeys, activityIds } = buildPayload(draft, context);
    try {
      for (const [index, photo] of photos.entries()) {
        if (!photo.blobName) {
          const blobName = await uploadPhoto(photo.file, (percent) =>
            setUploadProgress((old) => ({ ...old, [photo.key]: percent }))
          );
          photos[index] = { ...photo, blobName };
        }
      }
      update({ photos });
      const { payload } = buildPayload({ ...draft, photos }, context);
      const path = `/api/projects/${encodeURIComponent(projectId)}/submissions`;
      const { id } = await apiPost<{ id: string }>(path, payload);
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage errors.
      }
      toast.success("Progress sent for review");
      router.push(`/projects/${projectId}/submissions/${id}`);
      router.refresh();
    } catch (error) {
      // A rejected photo is deleted by the API, so upload every file again on the next try.
      update({ photos: draft.photos.map((photo) => ({ ...photo, blobName: undefined })) });
      setUploadProgress({});
      if (error instanceof ApiRequestError) {
        const mapped = toFieldErrors(error.fieldErrors, valueKeys, activityIds);
        fail(mapped, error.message, firstErrorStep(mapped));
      } else {
        fail({}, "Could not send this update. Check your connection and try again.");
      }
    }
  }

  const currentMeta = SUBMISSION_STEPS[step - 1]!;

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="scroll-mt-20 space-y-5" noValidate method="post">
      <StepBar step={step} reachedStep={reachedStep} onSelect={(target) => { if (!saving) goToStep(target); }} />

      <DraftStatus savedAt={savedAt} hasPhotos={draft.photos.length > 0} unavailable={draftUnavailable} />

      {restored ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm text-indigo-950"
        >
          <span>
            Draft restored ·{" "}
            <button
              type="button"
              onClick={discardDraft}
              disabled={saving}
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2 hover:text-indigo-700 sm:min-h-0"
            >
              Discard
            </button>
          </span>
        </div>
      ) : null}

      <div className="space-y-4">
        <h3 ref={stepHeadingRef} tabIndex={-1} className="text-base font-semibold text-slate-900 focus:outline-none">
          {currentMeta.number}. {currentMeta.title}
        </h3>

        {step === 1 ? (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="sr-only">1 Reporting period</legend>
            {(["periodStart", "periodEnd"] as const).map((name) => (
              <LabelledField
                key={name}
                id={name}
                label={name === "periodStart" ? "Period start" : "Period end"}
                error={errors[name]}
              >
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
        ) : null}

        {step === 2 ? (
          <ValueFields
            hideHeading
            context={context}
            values={draft.values}
            errors={errors}
            onChange={(key, value) => update({ values: { ...draft.values, [key]: value } })}
          />
        ) : null}

        {step === 3 ? (
          <section className="space-y-3">
            {context.activities.length === 0 ? (
              <p className="text-sm text-slate-600">This project has no activities yet.</p>
            ) : null}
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
                  <LabelledField
                    id={`state-${activity.id}`}
                    label="Status"
                    hint={activity.milestoneTitle}
                    error={errors[`state:${activity.id}`]}
                  >
                    {(props) => (
                      <NativeSelect
                        {...props}
                        value={row.state}
                        onChange={(event) => set({ state: event.target.value as ActivityState | "" })}
                      >
                        <option value="">No update</option>
                        {ACTIVITY_STATES.map((value) => (
                          <option key={value} value={value}>
                            {ACTIVITY_STATE_LABELS[value]}
                          </option>
                        ))}
                      </NativeSelect>
                    )}
                  </LabelledField>
                  <LabelledField id={`note-${activity.id}`} label="Activity note (optional)" error={errors[`note:${activity.id}`]}>
                    {(props) => (
                      <Input {...props} maxLength={1000} value={row.note} onChange={(event) => set({ note: event.target.value })} />
                    )}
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
        ) : null}

        {step === 4 ? (
          <section className="space-y-4">
            <LabelledField id="notes" label="Notes (optional)" hint="Use totals and general notes. Leave out beneficiaries’ names and contact details." error={errors.notes}>
              {(props) => (
                <Textarea {...props} maxLength={4000} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} />
              )}
            </LabelledField>
            <PhotoFields
              photos={draft.photos}
              error={errors.evidence}
              onChange={(photos) => update({ photos })}
              onError={(problem) => setErrors((old) => ({ ...old, evidence: problem }))}
              progress={uploadProgress}
            />
          </section>
        ) : null}

        {step === 5 ? (
          <>
            <SubmissionSummary context={context} draft={draft} onEditStep={(target) => { if (!saving) goToStep(target); }} />
            {saving && draft.photos.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-stone-200 p-3">
                <p role="status" className="text-sm font-medium">Uploading photos and sending update…</p>
                <ul className="space-y-2">
                  {draft.photos.map((photo) => (
                    <li key={photo.key} className="space-y-1">
                      <p className="break-all text-sm text-slate-600">{photo.file.name} · {uploadProgress[photo.key] ?? 0}%</p>
                      <progress aria-label={`Upload of ${photo.file.name}`} className="block h-2 w-full accent-blue-700" max={100} value={uploadProgress[photo.key] ?? 0} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <div ref={errorRef} tabIndex={-1} aria-live="polite" className="focus:outline-none">
        {message ? (
          <Alert variant="error" role="alert">
            {message}
          </Alert>
        ) : null}
      </div>

      <div className="sticky bottom-0 z-20 -mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        {step > 1 ? (
          <Button type="button" variant="outline" size="lg" className="min-h-11" onClick={handleBack} disabled={saving}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step < 5 ? (
          <Button type="submit" size="lg" className="min-h-11">
            Continue
          </Button>
        ) : (
          <Button type="submit" size="lg" loading={saving} className="min-h-11">
            {saving ? "Submitting..." : context.correcting ? "Submit correction" : "Submit progress"}
          </Button>
        )}
      </div>
    </form>
  );
}
