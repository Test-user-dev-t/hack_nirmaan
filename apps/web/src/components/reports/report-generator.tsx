"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import type { ReportPreview } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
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
        <Button type="submit" variant="outline" disabled={busy !== ""}>
          {busy === "preview" ? "Loading..." : "Preview"}
        </Button>
      </form>
      {message ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {message}
        </p>
      ) : null}
      {preview ? (
        <div className="space-y-4">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 print:hidden">
            <Badge variant="info">
              <Eye aria-hidden="true" />
              Preview, not saved
            </Badge>
          </div>
          <ReportView data={preview.report.data} photos={preview.report.photos} />
          <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-slate-50/80 px-5 py-4 print:hidden">
            {previewIsCurrent ? (
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" onClick={generate} disabled={busy !== ""}>
                  {busy === "generate" ? "Generating..." : "Generate report"}
                </Button>
                <p className="text-sm text-slate-600">
                  This saves a fixed copy with a PDF version and cannot be changed afterwards.
                </p>
              </div>
            ) : (
              <p role="status" className="text-sm font-medium text-amber-800">
                The period changed. Preview again before generating.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
