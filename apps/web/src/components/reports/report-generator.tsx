"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ReportPreview } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { LabelledField } from "@/components/submissions/labelled-field";
import { ReportView } from "./report-view";

interface Period {
  periodStart: string;
  periodEnd: string;
}

/** Choose a period, preview the report, then generate a frozen version of it. */
export function ReportGenerator({ projectId, defaultPeriod }: { projectId: string; defaultPeriod: Period }) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [preview, setPreview] = useState<{ period: Period; report: ReportPreview } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"" | "preview" | "generate">("");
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
  }

  async function showPreview(): Promise<void> {
    setBusy("preview");
    setErrors({});
    setMessage("");
    try {
      const query = new URLSearchParams({ periodStart: period.periodStart, periodEnd: period.periodEnd });
      setPreview({ period, report: await apiGet<ReportPreview>(`${base}/preview?${query}`) });
    } catch (error) {
      setPreview(null);
      failed(error);
    } finally {
      setBusy("");
    }
  }

  async function generate(): Promise<void> {
    setBusy("generate");
    setMessage("");
    try {
      const { id } = await apiPost<{ id: string }>(base, period);
      router.push(`/projects/${projectId}/reports/${id}`);
      router.refresh();
    } catch (error) {
      failed(error);
      setBusy("");
    }
  }

  return (
    <div className="space-y-4">
      <form
        className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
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
        <Button type="submit" variant="outline" disabled={busy !== ""}>
          {busy === "preview" ? "Loading..." : "Preview"}
        </Button>
      </form>
      {message ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {message}
        </p>
      ) : null}
      {preview ? (
        <div className="space-y-4 rounded-md border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Preview, not saved</p>
          <ReportView data={preview.report.data} photos={preview.report.photos} />
          {previewIsCurrent ? (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-600">
                Generating saves this exact content as a new version with a PDF. It cannot be changed afterwards.
              </p>
              <Button type="button" onClick={generate} disabled={busy !== ""}>
                {busy === "generate" ? "Generating..." : "Generate report"}
              </Button>
            </div>
          ) : (
            <p role="status" className="text-sm text-amber-800">The period changed. Preview again before generating.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
