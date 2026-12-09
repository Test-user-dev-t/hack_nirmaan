"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { fieldSubmissionSchema, uploadUrlRequestSchema, type FieldToday, type FieldUpdate } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { uploadPhoto } from "@/lib/upload-photo";
import { cn } from "@/lib/utils";
import { getToday, getUpdate, useFieldResource, useOnline } from "./field-data";
import {
  clearDraft, createDraft, draftBody, fieldDraftKey, newFieldId, restoreDraft, saveDraft,
  type DraftPhoto, type FieldDraft,
} from "./field-draft";
import { FieldPhotos } from "./field-photos";
import { ActivityField, ExpenseFields, KpiField } from "./field-progress-fields";
import { FieldCard, FieldData, FieldEmpty, FieldHeading, FieldLink, FieldLoading, fieldControl, fieldErrorMessage, fieldMuted, fieldOutline, fieldPrimary } from "./field-ui";

type DraftMessage = { variant: "error" | "success" | "warning" | "info"; body: string };

function ProgressForm({ site, draftKey, correction, focusActivity }: {
  site: FieldToday;
  draftKey: string;
  correction?: FieldUpdate;
  focusActivity?: string;
}) {
  const id = useId();
  const online = useOnline();
  const [draft, setDraft] = useState<FieldDraft | null>(null);
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [upload, setUpload] = useState("");
  const [missingPhotos, setMissingPhotos] = useState(false);
  const [message, setMessage] = useState<DraftMessage | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const stored = await restoreDraft(draftKey);
        if (!active) return;
        if (stored) {
          setDraft(stored.draft);
          setPhotos(stored.photos);
          setMissingPhotos(stored.missingPhotos);
          setMessage({ variant: "info", body: "Draft restored from this phone." });
        } else {
          setDraft(createDraft(site, newFieldId(), new Date().toISOString(), correction));
        }
      } catch {
        if (!active) return;
        setDraft(createDraft(site, newFieldId(), new Date().toISOString(), correction));
        setMessage({ variant: "warning", body: "Could not restore the saved draft on this phone." });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [draftKey, site, correction]);

  useEffect(() => {
    if (!loading && window.location.hash === "#field-activity") {
      document.getElementById("field-activity")?.focus();
    }
  }, [loading]);

  if (loading) return <FieldLoading form label="Loading progress form" />;
  if (submittedId) return (
    <FieldCard className="space-y-3">
      <Alert role="status" variant="success" title={correction ? "Correction submitted" : "Progress submitted"}>
        You can follow its review in your update history.
      </Alert>
      <FieldLink href={`/field/updates/${encodeURIComponent(submittedId)}`}>View update</FieldLink>
    </FieldCard>
  );
  if (!draft) return <FieldEmpty title="No reporting periods available" />;
  if (correction?.corrected && !draft.preparedEvidence) {
    return <FieldEmpty title="This update already has a correction">Open the newest update in your history to make another correction.</FieldEmpty>;
  }
  if (!draft.preparedEvidence && !site.kpis.length && !site.activities.length) {
    return <FieldEmpty title="Nothing to report yet">Ask Operations to check the setup for your site.</FieldEmpty>;
  }
  const currentDraft = draft;
  const pending = currentDraft.preparedEvidence !== undefined;
  const periods = site.months.some((period) => period.start === currentDraft.period.start)
    ? site.months : [currentDraft.period, ...site.months];
  const orderedActivities = focusActivity
    ? [...site.activities].sort((a, b) => Number(b.id === focusActivity) - Number(a.id === focusActivity))
    : site.activities;
  const removedActivities = currentDraft.activities.filter((row) => !site.activities.some((activity) => activity.id === row.activityId));
  const removedValues = currentDraft.values.filter((row) => !site.kpis.some((kpi) => kpi.id === row.kpiId));

  function patch(fields: Partial<FieldDraft>) {
    setDraft((current) => current && { ...current, ...fields });
    setMessage(null);
  }

  async function saveOffline() {
    if (busy || missingPhotos) return;
    setBusy("save");
    setMessage(null);
    try {
      await saveDraft(draftKey, currentDraft, photos);
      setMessage({ variant: "success", body: "Draft saved on this phone. Open Submit when you're ready to send." });
    } catch {
      setMessage({ variant: "error", body: "Could not save the draft on this phone. Keep this page open and try again." });
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!navigator.onLine) {
      await saveOffline();
      return;
    }
    setMessage(null);
    if (!pending && (removedActivities.length > 0 || removedValues.length > 0 || missingPhotos)) {
      setMessage({ variant: "error", body: "Review the unavailable activities, figures or photos before sending." });
      return;
    }
    const schema = fieldSubmissionSchema(site);
    const initial = schema.safeParse(draftBody(currentDraft, site.site.id, []));
    if (!pending && !initial.success) {
      setMessage({ variant: "error", body: initial.error.issues[0]?.message ?? "Check the update and try again." });
      return;
    }

    setBusy("send");
    let attempt = currentDraft;
    try {
      let evidence = attempt.preparedEvidence;
      if (!evidence) {
        evidence = [];
        for (const [index, photo] of photos.entries()) {
          const metadata = uploadUrlRequestSchema.parse({
            fileName: photo.file.name, contentType: photo.file.type, sizeBytes: photo.file.size,
          });
          const blobName = await uploadPhoto(photo.file, (percent) => setUpload(`Uploading photo ${index + 1} of ${photos.length} (${percent}%)`));
          evidence.push({ ...metadata, blobName, consentForReports: photo.consentForReports });
        }
        const validated = schema.safeParse(draftBody(attempt, site.site.id, evidence));
        if (!validated.success) throw new Error(validated.error.issues[0]?.message ?? "Check the attached photos.");
        attempt = { ...attempt, preparedEvidence: evidence };
        setDraft(attempt);
        // Store the exact uploaded evidence and client ID before sending so a retry can replay it.
        await saveDraft(draftKey, attempt, photos).catch(() => undefined);
      }
      setUpload("");
      const endpoint = correction ? `/api/field/submissions/${encodeURIComponent(correction.id)}/correct` : "/api/field/submissions";
      const { id } = await apiPost<{ id: string; duplicate: boolean }>(endpoint, draftBody(attempt, site.site.id, evidence));
      setSubmittedId(id);
      void clearDraft(draftKey, attempt.clientId).catch(() => undefined);
    } catch (error) {
      // A validated rejection comes after the server checks for a replay. Other failures can
      // leave the result unknown, so keep the original payload and ID for the next attempt.
      if (error instanceof ApiRequestError && [400, 409, 422].includes(error.status)) {
        attempt = { ...attempt, preparedEvidence: undefined };
        setDraft(attempt);
      }
      const recoveredDraft = !missingPhotos && await saveDraft(draftKey, attempt, photos).then(() => true, () => false);
      const detail = error instanceof ApiRequestError ? Object.values(error.fieldErrors)[0] : undefined;
      const body = detail ?? fieldErrorMessage(error, "Could not send the update. Check your connection and try again.");
      setMessage({ variant: "error", body: recoveredDraft ? body : `${body} Keep this page open to keep your draft.` });
    } finally {
      setBusy(null);
      setUpload("");
    }
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      {online === false ? <Alert variant="warning" role="status">You’re offline. Save a draft and send it when you reconnect.</Alert> : null}
      {pending ? <Alert variant="info" role="status">This update is ready to retry. Send it again to confirm it reached Operations.</Alert> : null}
      {correction?.reviewerComment ? <Alert variant="warning" title="Review feedback"><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{correction.reviewerComment}</p></Alert> : null}
      {missingPhotos && !pending ? (
        <Alert variant="warning" title="Photos could not be restored">
          <p>Reattach the photos before sending, or continue without the missing files.</p>
          <Button type="button" variant="outline" className={fieldOutline} onClick={() => setMissingPhotos(false)}>Continue without missing files</Button>
        </Alert>
      ) : null}

      <fieldset disabled={Boolean(busy) || pending} className="min-w-0 space-y-4">
        <legend className="sr-only">Progress update</legend>
        <FieldCard className="space-y-3">
          <div>
            <p className={cn("text-xs font-medium", fieldMuted)}>Project</p>
            <p className="text-sm font-semibold [overflow-wrap:anywhere]">{site.project.name}</p>
            <p className={cn("text-[13px] [overflow-wrap:anywhere]", fieldMuted)}>{site.site.name}</p>
          </div>
          {correction ? (
            <div>
              <p className={cn("text-xs font-medium", fieldMuted)}>Reporting period</p>
              <p className="text-sm">{currentDraft.period.label}</p>
            </div>
          ) : (
            <div className="space-y-1">
              <Label htmlFor={`${id}-period`}>Reporting period</Label>
              <NativeSelect id={`${id}-period`} value={currentDraft.period.start} className={fieldControl} onChange={(event) => {
                const period = periods.find((period) => period.start === event.target.value);
                if (period) patch({ period });
              }}>
                {periods.map((period) => <option key={period.start} value={period.start}>{period.label}</option>)}
              </NativeSelect>
            </div>
          )}
        </FieldCard>

        {removedValues.length ? (
          <Alert variant="warning" title="Some previously reported figures are unavailable">
            <Button type="button" variant="outline" className={cn(fieldOutline, "h-auto whitespace-normal py-2")}
              onClick={() => patch({ values: currentDraft.values.filter((row) => !removedValues.includes(row)) })}>
              Remove unavailable figures
            </Button>
          </Alert>
        ) : null}
        {site.kpis.length ? (
          <section aria-labelledby={`${id}-indicators`} className="space-y-2">
            <h2 id={`${id}-indicators`} className="text-base font-semibold">Progress figures</h2>
            {site.kpis.map((kpi) => (
              <KpiField key={kpi.id} kpi={kpi} row={currentDraft.values.find((row) => row.kpiId === kpi.id)} onChange={(row) =>
                patch({ values: [...currentDraft.values.filter((value) => value.kpiId !== kpi.id), row] })
              } />
            ))}
          </section>
        ) : null}

        {orderedActivities.length || removedActivities.length ? (
          <FieldCard id="field-activity" tabIndex={-1} className="scroll-mt-4 space-y-4">
            <h2 className="text-sm font-semibold">Activity progress</h2>
            {removedActivities.length ? (
              <Alert variant="warning" title="Some previously reported activities are unavailable">
                <Button type="button" variant="outline" className={cn(fieldOutline, "h-auto whitespace-normal py-2")}
                  onClick={() => patch({ activities: currentDraft.activities.filter((row) => !removedActivities.includes(row)) })}>
                  Remove unavailable activities
                </Button>
              </Alert>
            ) : null}
            {orderedActivities.map((activity) => (
              <ActivityField key={activity.id} activity={activity} row={currentDraft.activities.find((row) => row.activityId === activity.id)}
                onChange={(row) => patch({
                  activities: [...currentDraft.activities.filter((item) => item.activityId !== activity.id), ...(row ? [row] : [])],
                })} />
            ))}
          </FieldCard>
        ) : null}

        <FieldPhotos photos={photos} onChange={(next) => { setPhotos(next); setMessage(null); }} disabled={Boolean(busy) || pending} />
        <ExpenseFields expenses={currentDraft.expenses} categories={site.expenseCategories} onChange={(expenses) => patch({ expenses })} />
        <FieldCard className="space-y-1">
          <Label htmlFor={`${id}-notes`}>Update notes (optional)</Label>
          <Textarea id={`${id}-notes`} className={fieldControl} value={currentDraft.notes} maxLength={4000}
            onChange={(event) => patch({ notes: event.target.value })} />
        </FieldCard>
      </fieldset>
      {message ? <Alert variant={message.variant} role={message.variant === "error" ? "alert" : "status"}>{message.body}</Alert> : null}
      {upload ? <p role="status" className={cn("text-sm", fieldMuted)}>{upload}</p> : null}
      <div className="grid grid-cols-2 gap-2.5">
        <Button type="button" variant="outline" className={cn(fieldOutline, "whitespace-normal")} loading={busy === "save"}
          disabled={busy === "send" || missingPhotos} onClick={() => void saveOffline()}>Save offline</Button>
        <Button type="submit" className={cn(fieldPrimary, "whitespace-normal")} loading={busy === "send"}
          disabled={busy === "save" || online === false}>{pending ? "Retry submit" : correction ? "Send correction" : "Submit update"}</Button>
      </div>
    </form>
  );
}

function CorrectionForm({ id, site, userId }: { id: string; site: FieldToday; userId: string }) {
  const load = useCallback(() => getUpdate(id), [id]);
  const update = useFieldResource(load);
  const key = fieldDraftKey(userId, site.site.id, id);
  return <FieldData resource={update} fallback={<FieldLoading form label="Loading correction form" />}>{({ update }) => <ProgressForm key={key} site={site} draftKey={key} correction={update} />}</FieldData>;
}

export function FieldSubmit({ userId, correctionId, activityId }: { userId: string; correctionId?: string; activityId?: string }) {
  const site = useFieldResource(getToday);
  return (
    <>
      <FieldHeading title={correctionId ? "Correct update" : "Submit progress"}
        back={correctionId ? { href: "/field/alerts", label: "Alerts" } : undefined} />
      <FieldData resource={site} fallback={<FieldLoading form label="Loading progress form" />}>
        {(data) => {
          if (correctionId) return <CorrectionForm key={correctionId} id={correctionId} site={data} userId={userId} />;
          const key = fieldDraftKey(userId, data.site.id);
          return <ProgressForm key={key} draftKey={key} site={data} focusActivity={activityId} />;
        }}
      </FieldData>
    </>
  );
}
