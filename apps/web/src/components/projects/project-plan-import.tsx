"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import {
  PROJECT_PLAN_IMPORT_FIELDS,
  type ProjectPlanImportField,
  type ProjectPlanImportMapping,
  type ProjectPlanImportPreview,
  type ProjectPlanImportResult,
} from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { readResponse } from "@/lib/api-error";

interface ImportColumns {
  headers: string[];
  sampleRows: { rowNumber: number; cells: string[] }[];
}

const INITIAL_MAPPING = Object.fromEntries(PROJECT_PLAN_IMPORT_FIELDS.map(({ key }) => [key, null])) as ProjectPlanImportMapping;
const FIELD_ALIASES: Record<ProjectPlanImportField, string[]> = {
  milestoneTitle: ["milestone", "milestonetitle", "milestone_name", "checkpoint"],
  milestoneDueDate: ["milestoneduedate", "milestone_due", "targetdate", "milestonedate"],
  milestoneDescription: ["milestonedescription", "milestone_notes"],
  activityTitle: ["activity", "activitytitle", "activity_name", "task"],
  activityDueDate: ["activityduedate", "activity_due", "activitydate"],
  activityOwnerEmail: ["activityowneremail", "owneremail", "owner_email", "manageremail"],
  activitySite: ["activitysite", "site", "location", "center"],
  expectedEvidence: ["expectedevidence", "evidence", "evidence_required"],
  kpiName: ["kpi", "kpiname", "indicator", "indicatorname", "impactindicator"],
  kpiUnit: ["kpiunit", "unit", "indicatorunit"],
  kpiType: ["kpitype", "type", "indicatortype"],
  kpiAggregation: ["kpiaggregation", "aggregation", "aggregationrule"],
  kpiFrequency: ["kpifrequency", "frequency", "reportingfrequency"],
  kpiTarget: ["kpitarget", "target", "targetvalue", "indicator_target"],
  kpiDeadline: ["kpideadline", "deadline", "targetdeadline"],
  kpiMilestone: ["kpimilestone", "indicator_milestone"],
};

function normalizedHeader(value: string): string {
  return value.toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, "");
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function saveCsv(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ProjectPlanImport({ projectId, projectName }: { projectId: string; projectName: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [columns, setColumns] = useState<ImportColumns | null>(null);
  const [mapping, setMapping] = useState<ProjectPlanImportMapping>(INITIAL_MAPPING);
  const [preview, setPreview] = useState<ProjectPlanImportPreview | null>(null);
  const [result, setResult] = useState<ProjectPlanImportResult | null>(null);
  const [busy, setBusy] = useState<"columns" | "preview" | "commit" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(action: "columns" | "preview" | "commit") {
    if (!file) return;
    setBusy(action);
    setError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/octet-stream",
        "X-Import-Filename": encodeURIComponent(file.name),
      };
      if (action !== "columns") headers["X-Import-Mapping"] = JSON.stringify(mapping);
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/import/${action}`, { method: "POST", headers, body: file });
      const data = await readResponse<ImportColumns | ProjectPlanImportPreview | ProjectPlanImportResult>(response);
      if (action === "columns") {
        const nextColumns = data as ImportColumns;
        setColumns(nextColumns);
        setPreview(null);
        setResult(null);
        setMapping((previous) => {
          const next = { ...previous };
          for (const field of PROJECT_PLAN_IMPORT_FIELDS) {
            const candidates = new Set([normalizedHeader(field.key), ...FIELD_ALIASES[field.key].map(normalizedHeader)]);
            const match = nextColumns.headers.find((header) => candidates.has(normalizedHeader(header)));
            if (match) next[field.key] = match;
          }
          return next;
        });
      } else if (action === "preview") {
        setPreview(data as ProjectPlanImportPreview);
        setResult(null);
      } else {
        setResult(data as ProjectPlanImportResult);
        setPreview(null);
        router.refresh();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The import could not be completed.");
    } finally {
      setBusy(null);
    }
  }

  function downloadTemplate(): void {
    const headers = PROJECT_PLAN_IMPORT_FIELDS.map(({ key }) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`));
    saveCsv("nirmaan-project-plan-template.csv", `${headers.join(",")}\n`);
  }

  function downloadErrors(): void {
    if (!preview) return;
    const headers = ["Row", ...PROJECT_PLAN_IMPORT_FIELDS.map(({ label }) => label), "Validation errors"];
    const rows = preview.rows.filter((row) => row.errors.length).map((row) => [String(row.rowNumber), ...PROJECT_PLAN_IMPORT_FIELDS.map(({ key }) => row.values[key]), row.errors.join("; ")]);
    saveCsv("nirmaan-import-errors.csv", [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n"));
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader actions={<Button type="button" variant="outline" onClick={downloadTemplate}><Download aria-hidden="true" />Download template</Button>}>
          <CardTitle>Move the project plan into ImpactHub</CardTitle>
          <CardDescription>Import milestones, activities, sites, and indicator commitments for {projectName}. Imported planning rows are validated and audited.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="grid gap-2 text-xs sm:grid-cols-4">
            {["1. Upload file", "2. Map columns", "3. Review validation", "4. Import valid rows"].map((step, index) => (
              <li key={step} className={`rounded-md border px-3 py-2 ${index === 0 && !columns ? "border-indigo-300 bg-indigo-50 text-indigo-800" : index === 1 && columns && !preview ? "border-indigo-300 bg-indigo-50 text-indigo-800" : index === 2 && preview ? "border-indigo-300 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{step}</li>
            ))}
          </ol>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label htmlFor="import-file">Spreadsheet (.xlsx or .csv, max 8 MB)</Label>
              <input
                id="import-file"
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setColumns(null); setPreview(null); setResult(null); setError(null);
                }}
                className="block w-full rounded-md border border-slate-300 bg-white text-sm file:mr-4 file:border-0 file:bg-slate-100 file:px-3 file:py-2"
              />
            </div>
            <Button type="button" variant="outline" disabled={!file || busy !== null} loading={busy === "columns"} onClick={() => void send("columns")}>
              <FileSpreadsheet aria-hidden="true" />Read columns
            </Button>
          </div>
          {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
          {columns ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Column mapping</h3>
                  <p className="text-xs text-slate-500">We matched common header names. Review the fields you plan to import.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {PROJECT_PLAN_IMPORT_FIELDS.map(({ key, label }) => (
                    <div key={key} className="space-y-1">
                      <Label htmlFor={`mapping-${key}`} className="text-xs">{label}</Label>
                      <NativeSelect id={`mapping-${key}`} value={mapping[key] ?? ""} onChange={(event) => setMapping((current) => ({ ...current, [key]: event.target.value || null }))}>
                        <option value="">Not mapped</option>
                        {columns.headers.map((header) => <option key={header} value={header}>{header}</option>)}
                      </NativeSelect>
                    </div>
                  ))}
                </div>
                {columns.sampleRows.length ? (
                  <details className="text-xs">
                    <summary className="cursor-pointer font-medium text-indigo-700">View the first {columns.sampleRows.length} data rows</summary>
                    <div className="mt-2 overflow-x-auto rounded-md border border-slate-200">
                      <table className="w-full text-left"><thead><tr>{columns.headers.map((header) => <th key={header} className="whitespace-nowrap bg-slate-50 px-2 py-1.5 font-medium">{header}</th>)}</tr></thead><tbody>{columns.sampleRows.map((row) => <tr key={row.rowNumber}><td className="px-2 py-1.5 text-slate-500">{row.rowNumber}</td>{row.cells.map((cell, index) => <td key={`${row.rowNumber}-${index}`} className="max-w-48 truncate px-2 py-1.5">{cell || "—"}</td>)}</tr>)}</tbody></table>
                    </div>
                  </details>
                ) : null}
                <Button type="button" disabled={busy !== null} loading={busy === "preview"} onClick={() => void send("preview")}>
                  <Upload aria-hidden="true" />Preview and validate
                </Button>
              </section>
              <Card className="self-start bg-slate-50/70">
                <CardHeader><CardTitle className="text-sm">What this imports</CardTitle><CardDescription>Project plans only. Progress values still go through the normal submission and review flow.</CardDescription></CardHeader>
                <CardContent className="text-xs leading-5 text-slate-600">
                  <ul className="list-disc space-y-1 pl-4">
                    <li>New milestones and activities under existing or imported milestones</li>
                    <li>Activity owners must already be members of this project</li>
                    <li>New sites are created as part of the import</li>
                    <li>Indicators include their initial target commitment</li>
                    <li>Existing names are kept and skipped instead of duplicated</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          ) : null}
          {preview ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex gap-2 text-sm">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-1 text-indigo-800"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{preview.validCount} valid</span>
                  {preview.invalidCount ? <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-1 text-indigo-800"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />{preview.invalidCount} with errors</span> : null}
                </div>
                <div className="flex gap-2">
                  {preview.invalidCount ? <Button type="button" variant="outline" size="sm" onClick={downloadErrors}><Download aria-hidden="true" />Download error rows</Button> : null}
                  <Button type="button" disabled={!preview.validCount || busy !== null} loading={busy === "commit"} onClick={() => void send("commit")}>Import {preview.validCount} valid rows</Button>
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Milestone</th><th className="px-3 py-2">Activity</th><th className="px-3 py-2">Indicator</th><th className="px-3 py-2">Validation</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{preview.rows.map((row) => (
                    <tr key={row.rowNumber} className={row.errors.length ? "bg-indigo-50/50" : ""}>
                      <td className="px-3 py-2 font-mono text-xs">{row.rowNumber}</td>
                      <td className="px-3 py-2">{row.values.milestoneTitle || "—"}</td>
                      <td className="px-3 py-2">{row.values.activityTitle || "—"}</td>
                      <td className="px-3 py-2">{row.values.kpiName || "—"}</td>
                      <td className="px-3 py-2 text-xs">
                        {row.errors.map((message) => <p key={message} className="text-indigo-700">{message}</p>)}
                        {row.warnings.map((message) => <p key={message} className="text-indigo-900">{message}</p>)}
                        {!row.errors.length && !row.warnings.length ? <span className="text-indigo-800">Ready</span> : null}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </section>
          ) : null}
          {result ? (
            <Alert variant="success" role="status">
              Imported {result.rowsImported} of {result.rowsRead} rows: {result.milestonesCreated} milestones, {result.activitiesCreated} activities, {result.indicatorsCreated} indicators, and {result.sitesCreated} sites created. {result.rowsSkipped} rows were skipped.
            </Alert>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
