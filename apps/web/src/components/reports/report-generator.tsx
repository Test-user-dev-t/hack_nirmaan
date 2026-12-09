"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import type { ReportPreview } from "@nirman/shared";
import { LabelledField } from "@/components/submissions/labelled-field";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
export function ReportGenerator({ projectId, projectName, partners, defaultPeriod }: { projectId: string; projectName: string; partners: string[]; defaultPeriod: Period }) {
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
    if (busy) return;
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
    if (busy || !previewIsCurrent) return;
    setBusy("generate");
    setMessage("");
    try {
      const { id } = await apiPost<{ id: string }>(base, period);
      toast.success("Report generated", "A frozen version is available to download or issue.");
      router.push(`/projects/${projectId}/reports/${id}`);
      router.refresh();
    } catch (error) {
      failed(error);
      setBusy("");
    }
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2.6fr)]">
      <Card className="border-stone-200 print:hidden">
        <CardHeader>
          <CardTitle as="h3">Report configuration</CardTitle>
          <CardDescription>Choose a reporting period and preview the approved data.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="space-y-2 rounded-lg bg-stone-50 p-3 text-sm">
            <div><dt className="text-xs text-slate-600">Project</dt><dd className="font-medium">{projectName}</dd></div>
            <div><dt className="text-xs text-slate-600">Funding partners</dt><dd>{partners.join(", ") || "No linked funders"}</dd></div>
          </dl>
          <form
            className="space-y-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void showPreview();
            }}
          >
            {(["periodStart", "periodEnd"] as const).map((name) => (
              <LabelledField key={name} id={`report-${name}`} label={name === "periodStart" ? "Period start" : "Period end"} error={errors[name]}>
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    required
                    disabled={busy !== ""}
                    value={period[name]}
                    onChange={(event) => setPeriod({ ...period, [name]: event.target.value })}
                  />
                )}
              </LabelledField>
            ))}
            <Button type="submit" variant="outline" disabled={busy !== ""} loading={busy === "preview"}>
              {busy === "preview" ? "Loading preview…" : "Preview"}
            </Button>
          </form>
          {message ? (
            <div ref={statusRef} tabIndex={-1} className="focus:outline-none">
              <Alert variant="error" role="alert">{message}</Alert>
            </div>
          ) : null}
          {previewIsCurrent ? (
            <>
              <Alert variant="info">Pending updates and photos without recorded consent are excluded.</Alert>
              <p className="text-sm text-slate-600">Generating saves a frozen version for review before issuance.</p>
              <Button type="button" className="bg-emerald-900 hover:bg-emerald-800" disabled={busy !== ""} loading={busy === "generate"} onClick={generate}>
                Generate report
              </Button>
            </>
          ) : null}
        </CardContent>
      </Card>
      <div ref={previewRef} tabIndex={-1} className="min-w-0 space-y-3 focus:outline-none">
        {previewIsCurrent && preview ? (
          <>
            <Badge variant="info"><Eye aria-hidden="true" /> Draft preview</Badge>
            <ReportView data={preview.report.data} photos={preview.report.photos} preview />
          </>
        ) : (
          <EmptyState icon={Eye} title="Report preview" description="Choose a period to see the report here." />
        )}
      </div>
    </div>
  );
}
