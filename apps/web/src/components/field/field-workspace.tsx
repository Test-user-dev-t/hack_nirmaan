"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  MapPin,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  FIELD_OUTCOME_LABELS,
  FIELD_OUTCOMES,
  FIELD_STATE_LABELS,
  fieldBlockerSchema,
  findBaseline,
  formatDate,
  isLowerValue,
  type FieldBlocker,
  type FieldOutcome,
  type FieldToday,
  type FieldUpdate,
} from "@nirman/shared";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { uploadPhoto } from "@/lib/upload-photo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

type FieldTab = "today" | "updates" | "blockers";

interface PendingPhoto {
  localId: string;
  file?: File;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  blobName?: string;
  progress: number;
  status: "uploading" | "uploaded" | "error";
  error?: string;
  consentForReports: boolean;
}

interface ExpenseDraft {
  amount: string;
  category: string;
  note: string;
}

const DRAFT_PREFIX = "nirman:field-draft:";

function randomClientId(): string {
  const raw = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `fld_${raw.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 48)}`;
}

/** Mobile-first site workspace for Nirmaan field coordinators (360px+ touch friendly). */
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
  const [tab, setTab] = useState<FieldTab>("today");
  const [correcting, setCorrecting] = useState<FieldUpdate | null>(null);

  const defaultMonth = initialToday.due ?? initialToday.months[0] ?? {
    start: initialToday.today.slice(0, 8) + "01",
    end: initialToday.today,
    label: "Latest month",
  };

  const [periodStart, setPeriodStart] = useState(defaultMonth.start);
  const [periodEnd, setPeriodEnd] = useState(defaultMonth.end);
  const [outcomes, setOutcomes] = useState<Record<string, FieldOutcome>>(() =>
    Object.fromEntries(initialToday.activities.map((a) => [a.id, a.outcome ?? "done"]))
  );
  const [actNotes, setActNotes] = useState<Record<string, string>>({});
  const [kpiValues, setKpiValues] = useState<Record<string, string>>({});
  const [decreaseReasons, setDecreaseReasons] = useState<Record<string, string>>({});
  const [expenses, setExpenses] = useState<ExpenseDraft[]>([]);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [notes, setNotes] = useState("");
  const [clientId, setClientId] = useState(() => randomClientId());
  const [draftRestored, setDraftRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Blocker state
  const [blockerBody, setBlockerBody] = useState("");
  const [blockerActivityId, setBlockerActivityId] = useState("");
  const [blockerError, setBlockerError] = useState<string | null>(null);
  const [sendingBlocker, setSendingBlocker] = useState(false);

  const draftKey = `${DRAFT_PREFIX}${initialToday.site.id}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (!saved) return;
      const parsed = JSON.parse(saved) as {
        periodStart?: string;
        periodEnd?: string;
        outcomes?: Record<string, FieldOutcome>;
        actNotes?: Record<string, string>;
        kpiValues?: Record<string, string>;
        decreaseReasons?: Record<string, string>;
        notes?: string;
      };
      if (parsed.periodStart) setPeriodStart(parsed.periodStart);
      if (parsed.periodEnd) setPeriodEnd(parsed.periodEnd);
      if (parsed.outcomes) setOutcomes((p) => ({ ...p, ...parsed.outcomes }));
      if (parsed.actNotes) setActNotes(parsed.actNotes);
      if (parsed.kpiValues) setKpiValues(parsed.kpiValues);
      if (parsed.decreaseReasons) setDecreaseReasons(parsed.decreaseReasons);
      if (parsed.notes) setNotes(parsed.notes);
      setDraftRestored(true);
    } catch {
      // Ignore corrupt local draft.
    }
  }, [draftKey]);

  useEffect(() => {
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ periodStart, periodEnd, outcomes, actNotes, kpiValues, decreaseReasons, notes })
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [draftKey, periodStart, periodEnd, outcomes, actNotes, kpiValues, decreaseReasons, notes]);

  function startCorrection(update: FieldUpdate): void {
    setCorrecting(update);
    setPeriodStart(update.periodStart);
    setPeriodEnd(update.periodEnd);
    setOutcomes(Object.fromEntries(update.activities.map((a) => [a.activityId, a.outcome])));
    setActNotes(Object.fromEntries(update.activities.filter((a) => a.note).map((a) => [a.activityId, a.note!])));
    setKpiValues(Object.fromEntries(update.values.map((v) => [v.kpiId, v.value])));
    setExpenses(update.expenses.map((e) => ({ amount: e.amount, category: String(e.category), note: e.note })));
    setNotes(update.notes ?? "");
    setClientId(randomClientId());
    setTab("today");
  }

  async function uploadOne(item: PendingPhoto): Promise<void> {
    if (!item.file) return;
    setPhotos((prev) => prev.map((p) => (p.localId === item.localId ? { ...p, status: "uploading", progress: 0, error: undefined } : p)));
    try {
      const blobName = await uploadPhoto(item.file, (pct) => {
        setPhotos((prev) => prev.map((p) => (p.localId === item.localId ? { ...p, progress: pct } : p)));
      });
      setPhotos((prev) => prev.map((p) => (p.localId === item.localId ? { ...p, blobName, status: "uploaded", progress: 100 } : p)));
    } catch (err) {
      setPhotos((prev) =>
        prev.map((p) =>
          p.localId === item.localId
            ? { ...p, status: "error", error: err instanceof Error ? err.message : "Upload interrupted." }
            : p
        )
      );
    }
  }

  function handleFilePick(files: FileList | null): void {
    if (!files) return;
    const incoming: PendingPhoto[] = Array.from(files).map((file) => ({
      localId: randomClientId(),
      file,
      fileName: file.name,
      contentType: file.type || "image/jpeg",
      sizeBytes: file.size,
      progress: 0,
      status: "uploading",
      consentForReports: false,
    }));
    setPhotos((prev) => [...prev, ...incoming]);
    for (const item of incoming) void uploadOne(item);
  }

  async function submitUpdate(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setFormError(null);
    if (photos.some((p) => p.status === "uploading")) {
      setFormError("Wait for photos to finish uploading before submitting.");
      return;
    }
    if (photos.some((p) => p.status === "error")) {
      setFormError("Retry or remove failed photo uploads before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        siteId: initialToday.site.id,
        periodStart,
        periodEnd,
        activities: initialToday.activities.map((a) => ({
          activityId: a.id,
          outcome: outcomes[a.id] ?? "done",
          note: actNotes[a.id]?.trim() || null,
        })),
        values: initialToday.kpis
          .filter((k) => (kpiValues[k.id] ?? "").trim() !== "")
          .map((k) => ({
            kpiId: k.id,
            value: kpiValues[k.id]!.trim(),
            decreaseReason: decreaseReasons[k.id]?.trim() || null,
          })),
        expenses: expenses
          .filter((e) => e.amount.trim() && e.category.trim())
          .map((e) => ({ amount: e.amount.trim(), category: e.category, note: e.note.trim() || null })),
        evidence: photos
          .filter((p) => p.status === "uploaded" && p.blobName)
          .map((p) => ({
            fileName: p.fileName,
            contentType: p.contentType,
            sizeBytes: p.sizeBytes,
            blobName: p.blobName!,
            consentForReports: p.consentForReports,
          })),
        notes: notes.trim() || null,
        clientId,
        capturedAt: new Date().toISOString(),
      };

      const url = correcting ? `/api/field/submissions/${correcting.id}/correct` : "/api/field/submissions";
      const res = await apiPost<{ id: string; duplicate?: boolean }>(url, payload);
      localStorage.removeItem(draftKey);
      setDraftRestored(false);
      setCorrecting(null);
      setPhotos([]);
      setExpenses([]);
      setClientId(randomClientId());
      toast.success(res.duplicate ? "Update already received safely." : "Update sent for operations check.");
      setTab("updates");
      router.refresh();
    } catch (err) {
      setFormError(err instanceof ApiRequestError ? err.message : "Could not send update. Your inputs stay saved locally—try again when signal returns.");
    } finally {
      setSubmitting(false);
    }
  }

  async function sendBlocker(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBlockerError(null);
    const parsed = fieldBlockerSchema.safeParse({
      body: blockerBody,
      activityId: blockerActivityId || null,
      clientId: randomClientId(),
    });
    if (!parsed.success) {
      setBlockerError(parsed.error.issues[0]?.message ?? "Check your note.");
      return;
    }
    setSendingBlocker(true);
    try {
      await apiPost("/api/field/blockers", parsed.data);
      setBlockerBody("");
      setBlockerActivityId("");
      toast.success("Blocker sent to your operations and partnership managers.");
      router.refresh();
    } catch (err) {
      setBlockerError(err instanceof ApiRequestError ? err.message : "Could not send blocker.");
    } finally {
      setSendingBlocker(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-20 sm:pb-6">
      <PageHeader
        title={initialToday.site.name}
        description={initialToday.project.name}
        meta={<Badge variant="default"><MapPin aria-hidden="true" /> Assigned site</Badge>}
      />

      {initialToday.due && !correcting ? (
        <Alert variant="warning" title={`${initialToday.due.label} update is due`}>
          Send your monthly activities, people reached, and site photos when ready.
        </Alert>
      ) : null}

      {draftRestored ? (
        <Alert variant="info" title="Draft saved on this phone · Not sent to server yet">
          Your last unsent numbers are restored. Review and tap Send update when ready.
        </Alert>
      ) : null}

      <div className="hidden sm:flex gap-2">
        <Button type="button" variant={tab === "today" ? "default" : "outline"} onClick={() => setTab("today")}>
          <Send aria-hidden="true" /> Send update
        </Button>
        <Button type="button" variant={tab === "updates" ? "default" : "outline"} onClick={() => setTab("updates")}>
          <ClipboardList aria-hidden="true" /> Updates ({initialUpdates.length})
        </Button>
        <Button type="button" variant={tab === "blockers" ? "default" : "outline"} onClick={() => setTab("blockers")}>
          <AlertTriangle aria-hidden="true" /> Blockers ({initialBlockers.filter((b) => !b.resolved).length})
        </Button>
      </div>

      {tab === "today" ? (
        <form onSubmit={submitUpdate} className="space-y-5">
          {correcting ? (
            <Alert variant="warning" title={`Correcting ${correcting.periodLabel}`}>
              {correcting.reviewerComment ?? "Update the highlighted numbers and resend."}
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>1. Reporting month</CardTitle>
            </CardHeader>
            <CardContent>
              <Label htmlFor="field-month">Month</Label>
              <NativeSelect
                id="field-month"
                className="mt-1.5 min-h-12 text-base"
                disabled={Boolean(correcting)}
                value={`${periodStart}|${periodEnd}`}
                onChange={(e) => {
                  const [s, end] = e.target.value.split("|");
                  if (s && end) {
                    setPeriodStart(s);
                    setPeriodEnd(end);
                  }
                }}
              >
                {initialToday.months.map((m) => (
                  <option key={m.start} value={`${m.start}|${m.end}`}>{m.label}</option>
                ))}
              </NativeSelect>
            </CardContent>
          </Card>

          {initialToday.activities.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>2. Activities at {initialToday.site.name}</CardTitle>
                <CardDescription>Tap Done, Partly done, or Not done for each activity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {initialToday.activities.map((a) => {
                  const val = outcomes[a.id] ?? "done";
                  return (
                    <div key={a.id} className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                      <p className="font-medium text-slate-900">{a.title}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {FIELD_OUTCOMES.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setOutcomes((p) => ({ ...p, [a.id]: opt }))}
                            aria-pressed={val === opt}
                            className={`min-h-11 rounded-lg border px-2 text-xs font-medium transition-colors sm:text-sm ${
                              val === opt
                                ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {FIELD_OUTCOME_LABELS[opt]}
                          </button>
                        ))}
                      </div>
                      {val !== "done" ? (
                        <div>
                          <Label htmlFor={`act-note-${a.id}`} className="text-xs">What happened? (required)</Label>
                          <Input
                            id={`act-note-${a.id}`}
                            className="mt-1 min-h-11"
                            value={actNotes[a.id] ?? ""}
                            onChange={(e) => setActNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                            placeholder="Briefly note why it is incomplete..."
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>3. People reached</CardTitle>
              <CardDescription>Enter whole numbers without commas. Last checked numbers are shown below each box.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {initialToday.kpis.map((k) => {
                const baseline = findBaseline(initialToday.baselines, k.id, initialToday.site.id);
                const val = kpiValues[k.id] ?? "";
                const lowered = baseline !== null && val.trim() !== "" && isLowerValue(val.trim(), baseline);
                return (
                  <div key={k.id} className="space-y-1.5">
                    <Label htmlFor={`kpi-${k.id}`}>{k.name} ({k.unit})</Label>
                    <Input
                      id={`kpi-${k.id}`}
                      inputMode="decimal"
                      className="min-h-12 text-base tabular-nums"
                      value={val}
                      onChange={(e) => setKpiValues((p) => ({ ...p, [k.id]: e.target.value }))}
                      placeholder={k.lastVerified ? `Last verified: ${k.lastVerified}` : "0"}
                    />
                    <p className="text-xs text-slate-500">
                      {k.lastVerified ? `Last verified for ${initialToday.site.name}: ${k.lastVerified} ${k.unit}` : "First report for this indicator"}
                    </p>
                    {lowered ? (
                      <div className="pt-1">
                        <Label htmlFor={`dec-${k.id}`} className="text-xs text-amber-800">
                          Lower than last verified ({baseline}) — say why
                        </Label>
                        <Input
                          id={`dec-${k.id}`}
                          className="mt-1 min-h-11"
                          value={decreaseReasons[k.id] ?? ""}
                          onChange={(e) => setDecreaseReasons((p) => ({ ...p, [k.id]: e.target.value }))}
                          placeholder="Reason for decrease..."
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              actions={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setExpenses((p) => [...p, { amount: "", category: String(initialToday.expenseCategories[0] ?? ""), note: "" }])
                  }
                >
                  <Plus aria-hidden="true" /> Add spending
                </Button>
              }
            >
              <CardTitle>4. Photos &amp; local spending (optional)</CardTitle>
              <CardDescription>Only mark consent when people in the photo agreed to donor sharing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center hover:border-indigo-400 hover:bg-indigo-50/30 has-focus-visible:ring-2 has-focus-visible:ring-indigo-600">
                <Camera className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                <span className="text-sm font-medium text-slate-900">Tap to capture or choose site photos</span>
                <span className="text-xs text-slate-500">Up to 10 MB each · Saved safely before submit</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="sr-only"
                  onChange={(e) => handleFilePick(e.target.files)}
                />
              </label>

              {photos.map((photo) => (
                <div key={photo.localId} className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-900">{photo.fileName}</span>
                    <div className="flex items-center gap-1.5">
                      {photo.status === "error" ? (
                        <Button type="button" variant="outline" size="sm" onClick={() => void uploadOne(photo)}>
                          <RefreshCw aria-hidden="true" /> Retry
                        </Button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setPhotos((p) => p.filter((x) => x.localId !== photo.localId))}
                        aria-label={`Remove ${photo.fileName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-all ${photo.status === "error" ? "bg-red-500" : "bg-indigo-600"}`}
                      style={{ width: `${photo.progress}%` }}
                    />
                  </div>
                  {photo.error ? <p className="text-red-700">{photo.error}</p> : null}
                  <label className="flex items-center gap-2 pt-1 text-slate-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-indigo-600"
                      checked={photo.consentForReports}
                      onChange={(e) =>
                        setPhotos((p) =>
                          p.map((x) => (x.localId === photo.localId ? { ...x, consentForReports: e.target.checked } : x))
                        )
                      }
                    />
                    Consent obtained for sharing in donor reports
                  </label>
                </div>
              ))}

              {expenses.map((exp, idx) => (
                <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
                  <Input
                    inputMode="decimal"
                    aria-label="Amount (INR)"
                    placeholder="Amount (INR)"
                    value={exp.amount}
                    onChange={(e) => setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))}
                  />
                  <NativeSelect
                    aria-label="Expense category"
                    value={exp.category}
                    onChange={(e) => setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))}
                  >
                    {initialToday.expenseCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </NativeSelect>
                  <div className="flex gap-1.5">
                    <Input
                      aria-label="What was bought?"
                      placeholder="What was bought?"
                      value={exp.note}
                      onChange={(e) => setExpenses((p) => p.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)))}
                    />
                    <button
                      type="button"
                      onClick={() => setExpenses((p) => p.filter((_, i) => i !== idx))}
                      aria-label="Remove spending line"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}

              <div>
                <Label htmlFor="field-notes">Notes for the team (optional)</Label>
                <Textarea id="field-notes" rows={3} className="mt-1.5" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Highlights, visits, or school context..." />
              </div>
            </CardContent>
          </Card>

          {formError ? <Alert variant="error" title="Could not send">{formError}</Alert> : null}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {correcting ? (
              <Button type="button" variant="outline" onClick={() => setCorrecting(null)}>
                Cancel correction
              </Button>
            ) : null}
            <Button type="submit" size="lg" className="min-h-12 w-full sm:w-auto" loading={submitting}>
              <UploadCloud aria-hidden="true" />
              {correcting ? "Send correction" : "Send update"}
            </Button>
          </div>
        </form>
      ) : null}

      {tab === "updates" ? (
        <div className="space-y-3">
          {initialUpdates.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-sm text-slate-500">No updates sent from {initialToday.site.name} yet.</CardContent>
            </Card>
          ) : (
            initialUpdates.map((u) => (
              <Card key={u.id}>
                <CardHeader
                  actions={
                    <Badge variant={u.state === "approved" ? "success" : u.state === "changes_requested" ? "danger" : "warning"}>
                      {u.state === "approved" ? <CheckCircle2 aria-hidden="true" /> : <Clock aria-hidden="true" />}
                      {FIELD_STATE_LABELS[u.state]}
                    </Badge>
                  }
                >
                  <CardTitle>{u.periodLabel}</CardTitle>
                  <CardDescription>Sent {formatDate(u.submittedAt)}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {u.reviewerComment ? (
                    <Alert variant="warning" title="Feedback from team">{u.reviewerComment}</Alert>
                  ) : null}
                  {u.notes ? <p className="text-slate-700">{u.notes}</p> : null}
                  {u.state === "changes_requested" && !u.corrected ? (
                    <Button type="button" size="sm" onClick={() => startCorrection(u)}>
                      Fix &amp; resend update
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {tab === "blockers" ? (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Raise a site blocker</CardTitle>
              <CardDescription>Report infrastructure, attendance, or supply issues immediately—no need to wait for month-end.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={sendBlocker} className="space-y-3">
                {initialToday.activities.length > 0 ? (
                  <div>
                    <Label htmlFor="blocker-activity">Activity affected (optional)</Label>
                    <NativeSelect
                      id="blocker-activity"
                      className="mt-1 min-h-11"
                      value={blockerActivityId}
                      onChange={(e) => setBlockerActivityId(e.target.value)}
                    >
                      <option value="">Whole site</option>
                      {initialToday.activities.map((a) => (
                        <option key={a.id} value={a.id}>{a.title}</option>
                      ))}
                    </NativeSelect>
                  </div>
                ) : null}
                <div>
                  <Label htmlFor="blocker-body">What is stuck?</Label>
                  <Textarea
                    id="blocker-body"
                    rows={3}
                    className="mt-1"
                    value={blockerBody}
                    onChange={(e) => setBlockerBody(e.target.value)}
                    placeholder="e.g. Electrical wiring pending in 2 classrooms..."
                  />
                </div>
                {blockerError ? <p role="alert" className="text-xs text-red-700">{blockerError}</p> : null}
                <Button type="submit" className="min-h-11 w-full sm:w-auto" loading={sendingBlocker}>
                  <FileWarning aria-hidden="true" />
                  Send blocker
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {initialBlockers.map((b) => (
              <Card key={b.id}>
                <CardContent className="flex items-start justify-between gap-3 pt-5 text-sm">
                  <div className="space-y-1">
                    <p className="font-medium text-slate-900">{b.body}</p>
                    <p className="text-xs text-slate-500">
                      {b.activityTitle ? `${b.activityTitle} · ` : ""}Raised {formatDate(b.raisedAt)}
                    </p>
                  </div>
                  <Badge variant={b.resolved ? "success" : "danger"}>
                    {b.resolved ? "Sorted" : "Open"}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mobile bottom quick navigation (48px targets) */}
      <nav
        aria-label="Field sections"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white sm:hidden"
      >
        {(
          [
            ["today", "Today", Send],
            ["updates", "Updates", ClipboardList],
            ["blockers", "Blockers", AlertTriangle],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
              tab === key ? "text-indigo-700" : "text-slate-600"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
