"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Camera, CheckCircle2, Clock, Flag, Plus, Send } from "lucide-react";
import {
  FIELD_OUTCOMES,
  FIELD_OUTCOME_LABELS,
  FIELD_STATE_LABELS,
  isLowerValue,
  type FieldBlocker,
  type FieldOutcome,
  type FieldToday,
  type FieldUpdate,
} from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";
import { uploadPhoto } from "@/lib/upload-photo";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

interface UploadedPhotoDraft {
  blobName: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  consentForReports: boolean;
}

function makeClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  }
  return `fld_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function stateTone(state: FieldUpdate["state"]): "success" | "warning" | "secondary" {
  if (state === "approved") return "success";
  if (state === "changes_requested") return "warning";
  return "secondary";
}

export function FieldWorkspace({
  initialToday,
  initialUpdates,
  initialBlockers,
}: {
  initialToday: FieldToday;
  initialUpdates: FieldUpdate[];
  initialBlockers: FieldBlocker[];
}) {
  const router = useRouter();
  const [today, setToday] = useState<FieldToday>(initialToday);
  const [updates, setUpdates] = useState<FieldUpdate[]>(initialUpdates);
  const [blockers, setBlockers] = useState<FieldBlocker[]>(initialBlockers);

  const [formOpen, setFormOpen] = useState(false);
  const [correcting, setCorrecting] = useState<FieldUpdate | null>(null);
  const [periodStart, setPeriodStart] = useState(
    initialToday.due?.start ?? initialToday.months[0]?.start ?? initialToday.today
  );
  const [kpiValues, setKpiValues] = useState<Record<string, string>>({});
  const [decreaseReasons, setDecreaseReasons] = useState<Record<string, string>>({});
  const [activityOutcomes, setActivityOutcomes] = useState<Record<string, FieldOutcome>>({});
  const [activityNotes, setActivityNotes] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<UploadedPhotoDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clientId, setClientId] = useState<string>(() => makeClientId());

  const [blockerText, setBlockerText] = useState("");
  const [blockerActivityId, setBlockerActivityId] = useState("");
  const [sendingBlocker, setSendingBlocker] = useState(false);

  const selectedMonth =
    today.months.find((m) => m.start === periodStart) ??
    today.due ??
    today.months[0];

  async function refreshAll(): Promise<void> {
    const [nextToday, nextSubs, nextBlockers] = await Promise.all([
      apiGet<FieldToday>("/api/field/today"),
      apiGet<{ updates: FieldUpdate[] }>("/api/field/submissions"),
      apiGet<{ blockers: FieldBlocker[] }>("/api/field/blockers"),
    ]);
    setToday(nextToday);
    setUpdates(nextSubs.updates);
    setBlockers(nextBlockers.blockers);
    router.refresh();
  }

  function openNewUpdate(): void {
    setCorrecting(null);
    setPeriodStart(today.due?.start ?? today.months[0]?.start ?? today.today);
    setKpiValues({});
    setDecreaseReasons({});
    setActivityOutcomes({});
    setActivityNotes({});
    setNotes("");
    setPhotos([]);
    setClientId(makeClientId());
    setFormOpen(true);
  }

  function openCorrection(u: FieldUpdate): void {
    setCorrecting(u);
    setPeriodStart(u.periodStart);
    const kv: Record<string, string> = {};
    for (const v of u.values) kv[v.kpiId] = v.value;
    setKpiValues(kv);
    setDecreaseReasons({});
    const ao: Record<string, FieldOutcome> = {};
    const an: Record<string, string> = {};
    for (const a of u.activities) {
      ao[a.activityId] = a.outcome;
      if (a.note) an[a.activityId] = a.note;
    }
    setActivityOutcomes(ao);
    setActivityNotes(an);
    setNotes(u.notes ?? "");
    setPhotos([]);
    setClientId(makeClientId());
    setFormOpen(true);
  }

  async function handleFileSelect(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const blobName = await uploadPhoto(file);
        setPhotos((prev) => [
          ...prev,
          {
            blobName,
            fileName: file.name,
            contentType: file.type,
            sizeBytes: file.size,
            consentForReports: false,
          },
        ]);
      }
      toast.success("Photo uploaded");
    } catch (e) {
      toast.error("Upload failed", e instanceof Error ? e.message : "Check the file type and size.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!selectedMonth) return;

    const values = Object.entries(kpiValues)
      .filter(([, val]) => val.trim() !== "")
      .map(([kpiId, val]) => ({
        kpiId,
        value: val.trim(),
        decreaseReason: decreaseReasons[kpiId]?.trim() || null,
      }));

    const activities = Object.entries(activityOutcomes).map(([activityId, outcome]) => ({
      activityId,
      outcome,
      note: activityNotes[activityId]?.trim() || null,
    }));

    setSubmitting(true);
    try {
      const payload = {
        siteId: today.site.id,
        periodStart: selectedMonth.start,
        periodEnd: selectedMonth.end,
        values,
        activities,
        expenses: [],
        evidence: photos,
        notes: notes.trim() || null,
        clientId,
        capturedAt: new Date().toISOString(),
      };
      if (correcting) {
        await apiPost(`/api/field/submissions/${correcting.id}/correct`, payload);
        toast.success("Correction sent for review");
      } else {
        await apiPost("/api/field/submissions", payload);
        toast.success("Progress update submitted");
      }
      setFormOpen(false);
      await refreshAll();
    } catch (e) {
      toast.error("Could not send update", e instanceof Error ? e.message : "Check the fields and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBlocker(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!blockerText.trim()) return;
    setSendingBlocker(true);
    try {
      await apiPost("/api/field/blockers", {
        body: blockerText.trim(),
        activityId: blockerActivityId || null,
        clientId: makeClientId(),
      });
      setBlockerText("");
      setBlockerActivityId("");
      toast.success("Blocker sent to operations");
      await refreshAll();
    } catch (e) {
      toast.error("Could not send blocker", e instanceof Error ? e.message : "Try again.");
    } finally {
      setSendingBlocker(false);
    }
  }

  const submittedCount = updates.length;
  const changesCount = updates.filter((u) => u.state === "changes_requested" && !u.corrected).length;
  const approvedCount = updates.filter((u) => u.state === "approved").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`FIELD WORKSPACE · ${today.today}`}
        title="Your site, your work"
        description={`${today.site.name} · ${today.project.name}`}
        actions={
          <Button onClick={openNewUpdate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Submit progress
          </Button>
        }
      />

      {today.due ? (
        <div className="rounded-xl border border-line border-t-[3px] border-t-brand bg-surface p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">
                Current reporting period
              </p>
              <h2 className="font-serif text-2xl font-normal tracking-tight text-ink sm:text-3xl">
                {today.due.label} progress is due.
              </h2>
              <p className="max-w-xl text-sm text-ink-3">
                Submit your reported KPI values and activity progress. Operations checks and partnerships approves before numbers appear in reports.
              </p>
            </div>
            <Button size="lg" onClick={openNewUpdate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Submit {today.due.label}
            </Button>
          </div>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-ink-3">Updates sent</p>
            <p className="figures mt-1 text-3xl font-semibold text-ink">{formatCount(submittedCount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-ink-3">Needs changes</p>
            <p className={cn("figures mt-1 text-3xl font-semibold", changesCount > 0 ? "text-warn-ink" : "text-ink")}>
              {formatCount(changesCount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-ink-3">Verified</p>
            <p className="figures mt-1 text-3xl font-semibold text-ok-ink">{formatCount(approvedCount)}</p>
          </CardContent>
        </Card>
      </section>

      {formOpen ? (
        <Card className="border-brand/40">
          <CardHeader>
            <CardTitle>{correcting ? `Correct ${correcting.periodLabel} update` : "Submit monthly progress"}</CardTitle>
            <CardDescription>
              Updates are append-only with idempotent client retries. Photos are uploaded directly to private Blob storage.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {!correcting ? (
                <div className="max-w-xs space-y-2">
                  <Label htmlFor="field-period">Reporting month</Label>
                  <select
                    id="field-period"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink"
                  >
                    {today.months.map((m) => (
                      <option key={m.start} value={m.start}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {today.kpis.length > 0 ? (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-ink">Indicators</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {today.kpis.map((kpi) => {
                      const val = kpiValues[kpi.id] ?? "";
                      const needsReason =
                        kpi.lastVerified !== null &&
                        val.trim() !== "" &&
                        isLowerValue(val, kpi.lastVerified);
                      return (
                        <div key={kpi.id} className="space-y-2 rounded-lg border border-line bg-surface-2/40 p-3.5">
                          <Label htmlFor={`kpi-${kpi.id}`}>
                            {kpi.name} <span className="font-normal text-ink-3">({kpi.unit})</span>
                          </Label>
                          {kpi.lastVerified !== null ? (
                            <p className="text-xs text-ink-3">Last verified at your site: {kpi.lastVerified}</p>
                          ) : null}
                          <Input
                            id={`kpi-${kpi.id}`}
                            inputMode="decimal"
                            placeholder="0"
                            value={val}
                            onChange={(e) => setKpiValues((prev) => ({ ...prev, [kpi.id]: e.target.value }))}
                          />
                          {needsReason ? (
                            <div className="space-y-1 pt-1">
                              <Label htmlFor={`reason-${kpi.id}`} className="text-xs text-warn-ink">
                                Lower than last verified ({kpi.lastVerified}). Explain why:
                              </Label>
                              <Input
                                id={`reason-${kpi.id}`}
                                required
                                value={decreaseReasons[kpi.id] ?? ""}
                                onChange={(e) =>
                                  setDecreaseReasons((prev) => ({ ...prev, [kpi.id]: e.target.value }))
                                }
                              />
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {today.activities.length > 0 ? (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-ink">Activities</h3>
                  <div className="space-y-3">
                    {today.activities.map((act) => {
                      const chosen = activityOutcomes[act.id] ?? "";
                      return (
                        <div key={act.id} className="rounded-lg border border-line bg-surface-2/40 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-medium text-ink">{act.title}</span>
                            <div className="flex gap-1.5">
                              {FIELD_OUTCOMES.map((outcome) => (
                                <button
                                  key={outcome}
                                  type="button"
                                  onClick={() =>
                                    setActivityOutcomes((prev) => ({ ...prev, [act.id]: outcome }))
                                  }
                                  className={cn(
                                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                                    chosen === outcome
                                      ? "border-brand bg-brand text-on-brand"
                                      : "border-line bg-surface text-ink-2 hover:bg-surface-2"
                                  )}
                                >
                                  {FIELD_OUTCOME_LABELS[outcome]}
                                </button>
                              ))}
                            </div>
                          </div>
                          {chosen && chosen !== "done" ? (
                            <div className="mt-2">
                              <Input
                                required
                                placeholder="Briefly note what happened…"
                                value={activityNotes[act.id] ?? ""}
                                onChange={(e) =>
                                  setActivityNotes((prev) => ({ ...prev, [act.id]: e.target.value }))
                                }
                              />
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="field-photos" className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-ink-3" aria-hidden="true" />
                  Supporting photos (JPEG, PNG, WebP)
                </Label>
                <Input
                  id="field-photos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading}
                  onChange={(e) => void handleFileSelect(e.target.files)}
                />
                {photos.length > 0 ? (
                  <ul className="space-y-2 pt-1">
                    {photos.map((photo, idx) => (
                      <li key={photo.blobName} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-xs">
                        <span className="truncate font-medium text-ink">{photo.fileName}</span>
                        <label className="flex items-center gap-2 text-ink-2">
                          <input
                            type="checkbox"
                            checked={photo.consentForReports}
                            onChange={(e) =>
                              setPhotos((prev) =>
                                prev.map((p, i) =>
                                  i === idx ? { ...p, consentForReports: e.target.checked } : p
                                )
                              )
                            }
                          />
                          Consent for donor reports
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="field-notes">Notes (optional)</Label>
                <Textarea
                  id="field-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Context from the field this month…"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || uploading}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Sending…" : correcting ? "Send correction" : "Send update"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent submissions</CardTitle>
            <CardDescription>Corrections create a new row; prior records remain in history.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {updates.length === 0 ? (
              <p className="text-sm text-ink-3">No updates submitted yet for this site.</p>
            ) : (
              updates.map((u) => (
                <div key={u.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{u.periodLabel}</p>
                      <p className="text-xs text-ink-3">
                        {u.values.length} KPI value(s) · {u.activities.length} activity update(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={stateTone(u.state)}>
                        {u.state === "approved" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : u.state === "changes_requested" ? (
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {FIELD_STATE_LABELS[u.state]}
                      </Badge>
                      {u.state === "changes_requested" && !u.corrected ? (
                        <Button size="sm" variant="outline" onClick={() => openCorrection(u)}>
                          Correct
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {u.reviewerComment ? (
                    <p className="mt-2 rounded-md bg-warn-soft px-3 py-2 text-xs text-warn-ink">
                      Review note: {u.reviewerComment}
                    </p>
                  ) : null}
                  {u.notes ? <p className="mt-2 text-xs text-ink-2">{u.notes}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Site blockers
            </CardTitle>
            <CardDescription>Flag urgent issues without waiting for month-end.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleBlocker} className="space-y-3">
              <Textarea
                rows={2}
                required
                placeholder="What is blocking delivery?"
                value={blockerText}
                onChange={(e) => setBlockerText(e.target.value)}
              />
              {today.activities.length > 0 ? (
                <select
                  value={blockerActivityId}
                  onChange={(e) => setBlockerActivityId(e.target.value)}
                  aria-label="Related activity"
                  className="flex h-9 w-full rounded-lg border border-line-strong bg-surface px-3 text-xs text-ink"
                >
                  <option value="">General site blocker</option>
                  {today.activities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              ) : null}
              <Button type="submit" size="sm" className="w-full" disabled={sendingBlocker}>
                {sendingBlocker ? "Sending…" : "Raise blocker"}
              </Button>
            </form>

            <div className="space-y-2 border-t border-line pt-3">
              {blockers.length === 0 ? (
                <p className="text-xs text-ink-3">No blockers raised.</p>
              ) : (
                blockers.map((b) => (
                  <div key={b.id} className="rounded-lg border border-line px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">{b.activityTitle ?? "Site"}</span>
                      <Badge variant={b.resolved ? "success" : "warning"}>
                        {b.resolved ? "Resolved" : "Open"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-ink-2">{b.body}</p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
