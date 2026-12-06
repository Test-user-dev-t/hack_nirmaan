"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import type { ReportPreview } from "@nirman/shared";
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

/** Choose a period, preview the report, then generate a frozen version of it. */
export function ReportGenerator({ projectId, defaultPeriod }: { projectId: string; defaultPeriod: Period }) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>(defaultPeriod);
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
      setPreview({ period, report: await apiGet<ReportPreview>(`${base}/preview?${query}`) });
      queueMicrotask(() => previewRef.current?.focus());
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
