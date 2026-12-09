"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { FileSpreadsheet, Upload } from "lucide-react";
import {
  WORKBOOK_MAX_BYTES, formatDate, type WorkbookCommit, type WorkbookLineItemRow,
  type WorkbookPreview, type WorkbookProblem, type WorkbookProjectRow, type WorkbookSourceRow, type WorkbookUpload,
} from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TD, TH, TBody, THead, TR } from "@/components/ui/table";
import { apiPost } from "@/lib/api-client";

type UploadStep = "preview" | "commit";
type PreviewRow = WorkbookProjectRow | WorkbookLineItemRow;

function readUpload(file: File): Promise<WorkbookUpload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("The selected file could not be read."));
        return;
      }
      const contentBase64 = reader.result.split(",", 2)[1] ?? "";
      resolve({ fileName: file.name, contentBase64 });
    };
    reader.onerror = () => reject(new Error("The selected file could not be read."));
    reader.readAsDataURL(file);
  });
}

const location = (row: WorkbookSourceRow) => `${row.sheet} · row ${row.row}`;
const rowId = (row: WorkbookSourceRow) => `workbook-${encodeURIComponent(row.sheet)}-${row.row}`;
const dateLabel = (date: string | null) => date ? formatDate(date) : "—";

function ProblemChips({ problems }: { problems: WorkbookProblem[] }) {
  if (!problems.length) return <Badge variant="success">Ready</Badge>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {problems.map(({ field, severity, message }, index) => (
        <li key={`${field}-${index}`}>
          <Badge variant={severity === "error" ? "danger" : "warning"} className="whitespace-normal">
            <span>{field} · {severity === "error" ? "Fix needed" : "Warning"}</span>
          </Badge>
          <span className="sr-only"> {message}</span>
        </li>
      ))}
    </ul>
  );
}

function PreviewTable({ title, rows }: { title: string; rows: PreviewRow[] }) {
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <Table caption={title} keyboardScroll className="relative min-w-[660px]">
        <THead><TR><TH>Workbook row</TH><TH>Project and site</TH><TH>Dates and status</TH><TH>Checks</TH></TR></THead>
        <TBody>
          {rows.map((row) => (
            <TR id={rowId(row)} tabIndex={-1} key={rowId(row)} className="scroll-mt-24">
              <TD className="w-40 align-top">{location(row)}</TD>
              <TD className="w-56 break-words align-top">
                <p className="font-semibold text-ink">{"title" in row ? row.title || "Missing line item" : row.project || "Missing project"}</p>
                <p className="text-xs text-ink-3">
                  {["title" in row ? row.project : null, row.donor, row.site].filter(Boolean).join(" · ")}
                </p>
                {"title" in row ? row.monthUpdates.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-brand-ink">{row.monthUpdates.length} monthly {row.monthUpdates.length === 1 ? "note" : "notes"}</summary>
                    <ul className="mt-1 space-y-1 text-xs">
                      {row.monthUpdates.map(({ date, text }, index) => <li key={`${date}-${index}`}>{dateLabel(date)} · {text}</li>)}
                    </ul>
                  </details>
                ) : (
                  <p className="mt-1 text-xs text-ink-3">{[row.details.program, row.district, row.state].filter(Boolean).join(" · ")}</p>
                )}
                {row.people.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-brand-ink">Staff matches</summary>
                    <ul className="mt-1 space-y-1 text-xs">
                      {row.people.map(({ field, name, matchedName }, index) => (
                        <li key={`${field}-${index}`}>{field} · {matchedName || `${name} (unmatched)`}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </TD>
              <TD className="w-36 align-top">
                <p>{dateLabel(row.startDate)} – {dateLabel(row.endDate)}</p>
                {row.status && <p className="mt-1 text-xs capitalize text-ink-3">{row.status.toLowerCase().replaceAll("_", " ")}</p>}
              </TD>
              <TD className="align-top"><ProblemChips problems={row.problems} /></TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

function PreviewSummary({ preview }: { preview: WorkbookPreview }) {
  const problemRows = [...preview.projects, ...preview.lineItems].filter((row) => row.problems.length > 0);
  return (
    <>
      <section aria-labelledby="workbook-preview-heading" className="space-y-4">
        <div>
          <h2 id="workbook-preview-heading" className="text-xl font-semibold text-ink">Workbook preview</h2>
          <p role="status" className="text-sm text-ink-3">
            {preview.errorCount} {preview.errorCount === 1 ? "error" : "errors"} · {preview.warningCount} {preview.warningCount === 1 ? "warning" : "warnings"}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Donors", preview.donors.length],
            ["Projects", preview.projects.length],
            ["Line items", preview.lineItems.length],
            ["Monthly notes", preview.monthUpdateCount],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl border border-line bg-surface px-4 py-3">
              <dt className="text-sm font-medium text-ink-3">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{count}</dd>
            </div>
          ))}
        </dl>
        <PreviewTable title="Projects" rows={preview.projects} />
        <PreviewTable title="Line items" rows={preview.lineItems} />
      </section>
      {problemRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Workbook fixes and warnings</CardTitle>
            <CardDescription>Fix errors in Excel, then select the edited file and run the preview again.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {problemRows.map((row) => (
                <li key={rowId(row)} className="text-sm">
                  <a href={`#${encodeURIComponent(rowId(row))}`} className="font-semibold text-brand-ink underline underline-offset-2">{location(row)}</a>
                  <ul className="mt-1 space-y-1 text-ink-2">
                    {row.problems.map(({ field, severity, message }, index) => (
                      <li key={`${field}-${index}`}>
                        <span className={severity === "error" ? "font-medium text-bad-ink" : "font-medium text-warn-ink"}>
                          {severity === "error" ? "Fix" : "Warning"} · {field}
                        </span>{" "}{message}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {preview.unmatchedPeople.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Unmatched staff</CardTitle>
            <CardDescription>These names could not be matched to a single active staff account.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-ink-2">
              {preview.unmatchedPeople.map((person, index) => (
                <li key={`${rowId(person)}-${index}`}><strong>{person.name}</strong> · {person.field} · {location(person)}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export function TrackerImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [upload, setUpload] = useState<WorkbookUpload | null>(null);
  const [preview, setPreview] = useState<WorkbookPreview | null>(null);
  const [result, setResult] = useState<WorkbookCommit | null>(null);
  const [pending, setPending] = useState<UploadStep | null>(null);
  const [error, setError] = useState("");

  async function previewFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || pending) return;
    setError("");
    setPreview(null);
    setUpload(null);
    setResult(null);
    if (!/\.xlsx$/i.test(file.name) || !file.size || file.size > WORKBOOK_MAX_BYTES) {
      setError("Choose a non-empty .xlsx workbook no larger than 7 MB.");
      return;
    }
    setPending("preview");
    try {
      const payload = await readUpload(file);
      setPreview(await apiPost<WorkbookPreview>("/api/imports/workbook/preview", payload));
      setUpload(payload);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The workbook preview could not be loaded.");
    } finally {
      setPending(null);
    }
  }

  async function commit() {
    if (!upload || !preview || preview.errorCount || pending) return;
    setError("");
    setPending("commit");
    try {
      setResult(await apiPost<WorkbookCommit>("/api/imports/workbook/commit", upload));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The workbook could not be imported.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="size-5 text-brand-ink" aria-hidden="true" /> Select the tracker workbook</CardTitle>
          <CardDescription>Use an Excel .xlsx file up to 7 MB. Remove personal beneficiary information from any free-text cells before uploading.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={previewFile} className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-60 space-y-2">
              <Label htmlFor="tracker-file">Excel workbook</Label>
              <Input
                id="tracker-file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={pending !== null}
                onChange={(event) => {
                  setFile(event.currentTarget.files?.[0] ?? null);
                  setPreview(null);
                  setUpload(null);
                  setResult(null);
                  setError("");
                }}
              />
            </div>
            <Button type="submit" loading={pending === "preview"} disabled={!file || pending !== null}>
              <Upload aria-hidden="true" /> Preview workbook
            </Button>
          </form>
        </CardContent>
      </Card>
      {error && <Alert variant="error" role="alert" title={error} />}
      {preview && <PreviewSummary preview={preview} />}
      {preview && !result && (
        <Card>
          <CardHeader>
            <CardTitle>Save to ImpactHub</CardTitle>
            <CardDescription>
              {preview.errorCount ? "Fix the errors and preview the edited workbook to continue." : "Import the projects and line items, and add the monthly entries to project conversations."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" onClick={commit} loading={pending === "commit"} disabled={preview.errorCount > 0 || pending !== null}>
              Commit import
            </Button>
          </CardContent>
        </Card>
      )}
      {result && (
        <Alert variant="success" role="status" title={result.importId ? "Workbook imported" : "Workbook already up to date"}>
          {result.importId && <p>{result.projectsCreated} projects added, {result.projectsUpdated} updated. {result.lineItemsCreated} line items added, {result.lineItemsUpdated} updated. {result.notesCreated} monthly notes added.</p>}
          <Link href="/projects" className={buttonVariants({ variant: "link" })}>View projects</Link>
        </Alert>
      )}
    </div>
  );
}
