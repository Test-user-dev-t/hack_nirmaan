"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, FileDown, RotateCcw } from "lucide-react";
import type { ReportEdits, ReportPreview } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { ReportView } from "./report-view";

interface Period {
  periodStart: string;
  periodEnd: string;
}

/** Unsaved wording is kept in this browser per project and period, so a reload loses nothing. */
const draftKey = (projectId: string, period: Period) => `nirmaan:report-edits:${projectId}:${period.periodStart}:${period.periodEnd}`;

function readDraft(key: string): ReportEdits | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as ReportEdits) : null;
  } catch {
    return null;
  }
}

function hasEdits(edits: ReportEdits): boolean {
  return Object.values(edits).some((value) =>
    Array.isArray(value) ? value.length > 0 : typeof value === "object" && value !== null ? Object.values(value).some(Boolean) : Boolean(value)
  );
}

/**
 * Choose a period, preview the report, change its wording in place, check the PDF, then generate
 * a frozen version. `startFrom` pre-fills the wording of an earlier version (a new version is made;
 * the old one stays as it was).
 */
export function ReportGenerator({
  projectId,
  defaultPeriod,
  startFrom,
}: {
  projectId: string;
  defaultPeriod: Period;
  startFrom?: { versionNo: number; edits: ReportEdits };
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [edits, setEdits] = useState<ReportEdits>({});
  const [pdfBusy, setPdfBusy] = useState(false);
  const [preview, setPreview] = useState<{ period: Period; report: ReportPreview } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"" | "preview" | "generate">("");
  const statusRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const base = `/api/projects/${encodeURIComponent(projectId)}/reports`;
  const previewIsCurrent =
    preview !== null && preview.period.periodStart === period.periodStart && preview.period.periodEnd === period.periodEnd;

  function failed(error: unknown): void {
    if (error instanceof ApiRequestError) {
      setErrors(error.fieldErrors);
      setMessage(error.message);
    } else {
      setMessage("Something went wrong. Check your connection and try again.");
    }
    queueMicrotask(() => statusRef.current?.focus());
  }

  async function showPreview(): Promise<void> {
    setBusy("preview");
    setErrors({});
    setMessage("");
    try {
      const query = new URLSearchParams({ periodStart: period.periodStart, periodEnd: period.periodEnd });
      const report = await apiGet<ReportPreview>(`${base}/preview?${query}`);
      const fromEarlier =
        startFrom && period.periodStart === defaultPeriod.periodStart && period.periodEnd === defaultPeriod.periodEnd ? startFrom.edits : null;
      setEdits(readDraft(draftKey(projectId, period)) ?? fromEarlier ?? {});
      setPreview({ period, report });
      queueMicrotask(() => previewRef.current?.focus());
    } catch (error) {
      setPreview(null);
      failed(error);
    } finally {
      setBusy("");
    }
  }

  function changeEdits(next: ReportEdits): void {
    setEdits(next);
    try {
      window.localStorage.setItem(draftKey(projectId, period), JSON.stringify(next));
    } catch {
      // Private browsing or a full disk: the changes still apply on this page.
    }
  }

  function resetEdits(): void {
    window.localStorage.removeItem(draftKey(projectId, period));
    setEdits({});
    toast.success("Changes cleared", "The report is back to the standard wording.");
  }

  async function openPdf(): Promise<void> {
    // Open the tab now (inside the click) so pop-up blockers allow it, then fill it in.
    const tab = window.open("", "_blank");
    setPdfBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${base}/preview-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...period, edits }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? "The PDF preview could not be made.");
      }
      const url = URL.createObjectURL(await response.blob());
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      tab?.close();
      setMessage(error instanceof Error ? error.message : "The PDF preview could not be made.");
      queueMicrotask(() => statusRef.current?.focus());
    } finally {
      setPdfBusy(false);
    }
  }

  async function generate(): Promise<void> {
    setBusy("generate");
    setMessage("");
    try {
      const { id } = await apiPost<{ id: string }>(base, { ...period, edits });
      window.localStorage.removeItem(draftKey(projectId, period));
      toast.success("Report generated", "A frozen copy is saved with its PDF and Excel files.");
      router.push(`/projects/${projectId}/reports/${id}`);
      router.refresh();
    } catch (error) {
      failed(error);
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <form
        className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end print:hidden"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void showPreview();
        }}
      >
        {(["periodStart", "periodEnd"] as const).map((name) => (
          <LabelledField
            key={name}
            id={`report-${name}`}
            label={name === "periodStart" ? "Period start" : "Period end"}
            error={errors[name]}
          >
            {(props) => (
              <Input {...props} type="date" required value={period[name]} onChange={(event) => setPeriod({ ...period, [name]: event.target.value })} />
            )}
          </LabelledField>
        ))}
        <Button type="submit" variant="outline" disabled={busy !== ""} loading={busy === "preview"}>
          {busy === "preview" ? "Loading..." : "Preview"}
        </Button>
      </form>
      <div ref={statusRef} tabIndex={-1} aria-live="polite" className="focus:outline-none">
        {message ? (
          <Alert variant="error" role="alert">
            {message}
          </Alert>
        ) : null}
      </div>
      {preview ? (
        <div ref={previewRef} tabIndex={-1} aria-live="polite" className="space-y-4 focus:outline-none">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">
                <Eye aria-hidden="true" />
                Preview, not saved
              </Badge>
              {startFrom ? <Badge variant="secondary">Wording from version {startFrom.versionNo}</Badge> : null}
              {hasEdits(edits) ? <Badge variant="secondary">Your changes are kept as a draft in this browser</Badge> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasEdits(edits) ? (
                <Button type="button" variant="ghost" size="sm" onClick={resetEdits}>
                  <RotateCcw aria-hidden="true" /> Clear changes
                </Button>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => void openPdf()} disabled={!previewIsCurrent} loading={pdfBusy}>
                <FileDown aria-hidden="true" /> Preview PDF
              </Button>
            </div>
          </div>
          <p className="mx-auto max-w-4xl text-sm text-slate-600 print:hidden">
            Use <span className="font-medium">Edit</span> on any text to change it in place, add notes or captions, or leave out a
            section or photo. Figures come from approved updates and cannot be edited.
          </p>
          <ReportView data={preview.report.data} photos={preview.report.photos} editor={{ edits, onChange: changeEdits }} />
          <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-slate-50/80 px-5 py-4 print:hidden">
            {previewIsCurrent ? (
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" onClick={generate} disabled={busy !== ""} loading={busy === "generate"}>
                  {busy === "generate" ? "Generating..." : "Generate report"}
                </Button>
                <p className="text-sm text-slate-600">
                  This saves a fixed copy with a PDF version and cannot be changed afterwards.
                </p>
              </div>
            ) : (
              <Alert variant="warning" role="status">
                The period changed. Preview again before generating.
              </Alert>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
