import { Eye, EyeOff } from "lucide-react";
import {
  cellText,
  formatDate,
  reportTables,
  type ReportData,
  type ReportEdits,
  type ReportPhoto,
  type ReportSectionKey,
} from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { EditableText } from "./editable-text";
import { ReportStory } from "./report-story";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";

/** Present when staff may change the wording before the report is frozen. */
export interface ReportEditor {
  edits: ReportEdits;
  onChange: (next: ReportEdits) => void;
}

function SectionToggle({ hidden, title, onToggle }: { hidden: boolean; title: string; onToggle: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="print:hidden" onClick={onToggle} aria-pressed={hidden}>
      {hidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
      {hidden ? "Show in report" : "Leave out"}
      <span className="sr-only"> {title}</span>
    </Button>
  );
}

/**
 * A report on screen: the same tables the PDF and Excel files use, styled like a printed sheet.
 * With an editor, every piece of wording can be changed in place; the figures never can.
 */
export function ReportView({ data, photos, editor }: { data: ReportData; photos: ReportPhoto[]; editor?: ReportEditor }) {
  const tables = reportTables(data);
  const edits = editor?.edits ?? data.edits ?? {};
  const set = (patch: Partial<ReportEdits>) => editor?.onChange({ ...editor.edits, ...patch });
  const hidden = (key: ReportSectionKey) => edits.hiddenSections?.includes(key) ?? false;
  const toggleSection = (key: ReportSectionKey) =>
    set({ hiddenSections: hidden(key) ? edits.hiddenSections?.filter((k) => k !== key) : [...(edits.hiddenSections ?? []), key] });
  const setRecord = <K extends "sectionNotes" | "kpiComments" | "photoCaptions">(field: K, key: string, value: string) =>
    set({ [field]: { ...(edits[field] ?? {}), [key]: value || undefined } });
  const hiddenPhoto = (id: string) => edits.hiddenPhotos?.includes(id) ?? false;
  const shownPhotos = editor ? photos : photos.filter((p) => !hiddenPhoto(p.evidenceId));

  /** A section note: editable with an editor, plain text without one. */
  const sectionNote = (key: ReportSectionKey, title: string) =>
    editor ? (
      <EditableText
        label={`Note for ${title}`}
        value={edits.sectionNotes?.[key]}
        placeholder="Add a note for this section (optional)"
        maxLength={2000}
        onSave={(value) => setRecord("sectionNotes", key, value)}
        className="text-sm text-slate-700"
      />
    ) : edits.sectionNotes?.[key] ? (
      <p className="whitespace-pre-line text-sm text-slate-700">{edits.sectionNotes[key]}</p>
    ) : null;

  function kpiCommentList() {
    const comments = edits.kpiComments ?? {};
    if (!editor) {
      const rows = Object.entries(comments).filter(([, c]) => c);
      return rows.length ? (
        <ul className="space-y-1 text-sm text-slate-700">
          {rows.map(([name, comment]) => (
            <li key={name}>
              <span className="font-medium text-slate-900">{name}:</span> {comment}
            </li>
          ))}
        </ul>
      ) : null;
    }
    return (
      <div className="space-y-2 rounded-lg bg-slate-50/70 p-3 print:hidden">
        <p className="text-xs font-medium text-slate-600">Comments on KPIs (optional, shown under the table)</p>
        <ul className="space-y-2">
          {data.kpis.map((kpi) => (
            <li key={kpi.name} className="text-sm">
              <span className="font-medium text-slate-800">{kpi.name}</span>
              <EditableText
                label={`Comment on ${kpi.name}`}
                value={comments[kpi.name]}
                placeholder="Explain this figure, for example why it is ahead or behind"
                maxLength={1000}
                onSave={(value) => setRecord("kpiComments", kpi.name, value)}
                className="text-slate-700"
              />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-800 shadow-card sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="space-y-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          {editor ? (
            <EditableText
              label="Report title"
              value={edits.title}
              placeholder="Donor progress report (click Edit to change the title)"
              multiline={false}
              maxLength={120}
              onSave={(value) => set({ title: value || undefined })}
              className="text-xs font-semibold uppercase tracking-wider text-indigo-600"
            />
          ) : (
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">{edits.title ?? "Donor progress report"}</p>
          )}
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{data.project.name}</h2>
          {data.project.description ? (
            <p className="max-w-3xl text-sm text-slate-600">{data.project.description}</p>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Project code</dt>
            <dd className="mt-1 font-medium text-slate-900">{data.project.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Reporting period</dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">
              {formatDate(data.period.start)} to {formatDate(data.period.end)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Approved updates</dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">{data.approvedSubmissions} in period</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Privacy</dt>
            <dd className="mt-1 font-medium text-slate-900">Aggregate totals only</dd>
          </div>
        </dl>
      </header>

      {editor ? (
        <section aria-label="Summary" className="pt-6">
          <EditableText
            label="Summary"
            value={edits.summary}
            placeholder="Add a short summary for the funder: highlights, context, anything the figures do not show."
            maxLength={4000}
            onSave={(value) => set({ summary: value || undefined })}
            className="text-base leading-relaxed text-slate-800"
          />
        </section>
      ) : edits.summary ? (
        <p className="whitespace-pre-line pt-6 text-base leading-relaxed text-slate-800">{edits.summary}</p>
      ) : null}

      <div className="pt-6">
        <ReportStory data={data} />
      </div>

      <div className="divide-y divide-slate-200">
        {tables.map((table) => {
          if (hidden(table.key) && !editor) return null;
          if (hidden(table.key)) {
            return (
              <section key={table.key} className="flex items-center justify-between gap-3 py-4 print:hidden">
                <p className="text-sm text-slate-500">
                  <span className="font-medium text-slate-700">{table.title}</span> is left out of this report.
                </p>
                <SectionToggle hidden title={table.title} onToggle={() => toggleSection(table.key)} />
              </section>
            );
          }
          const isNumericCol = table.columns.map((_, colIndex) =>
            table.rows.some((row) => typeof row[colIndex] !== "string")
          );
          return (
            <section key={table.key} className="space-y-3 py-6 print:break-inside-avoid">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">{table.title}</h3>
                {editor ? <SectionToggle hidden={false} title={table.title} onToggle={() => toggleSection(table.key)} /> : null}
              </div>
              {sectionNote(table.key, table.title)}
              {table.rows.length === 0 ? (
                <p className="text-sm text-slate-500">{table.empty}</p>
              ) : (
                <Table caption={table.title}>
                  <THead>
                    <tr>
                      {table.columns.map((column, colIndex) => (
                        <TH key={column} className={isNumericCol[colIndex] ? numeric : undefined}>
                          {column}
                        </TH>
                      ))}
                    </tr>
                  </THead>
                  <TBody>
                    {table.rows.map((row, rowIndex) => (
                      <TR key={rowIndex}>
                        {row.map((cell, colIndex) => (
                          <TD
                            key={colIndex}
                            className={typeof cell === "string" && !isNumericCol[colIndex] ? "align-top" : `${numeric} align-top`}
                          >
                            {cellText(cell)}
                          </TD>
                        ))}
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
              {table.key === "kpis" ? kpiCommentList() : null}
            </section>
          );
        })}

        {hidden("photos") && !editor ? null : hidden("photos") ? (
          <section className="flex items-center justify-between gap-3 py-4 print:hidden">
            <p className="text-sm text-slate-500">
              <span className="font-medium text-slate-700">Photos</span> are left out of this report.
            </p>
            <SectionToggle hidden title="Photos" onToggle={() => toggleSection("photos")} />
          </section>
        ) : (
          <section className="space-y-3 pt-6 print:break-inside-avoid">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">Photos (shared with consent)</h3>
              {editor ? <SectionToggle hidden={false} title="Photos" onToggle={() => toggleSection("photos")} /> : null}
            </div>
            {sectionNote("photos", "Photos")}
            {shownPhotos.length === 0 ? (
              <p className="text-sm text-slate-500">No photos with consent in this period.</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {shownPhotos.map((photo) => {
                  const left = hiddenPhoto(photo.evidenceId);
                  const caption = edits.photoCaptions?.[photo.evidenceId];
                  return (
                    <li key={photo.evidenceId} className={`overflow-hidden rounded-lg border border-slate-200 bg-slate-50/40 ${left ? "opacity-50" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.readUrl} alt={caption || photo.fileName} className="h-36 w-full object-cover" />
                      <div className="space-y-2 px-3 py-2 text-xs text-slate-600">
                        {editor && !left ? (
                          <EditableText
                            label={`Caption for ${photo.fileName}`}
                            value={caption}
                            placeholder={photo.fileName}
                            multiline={false}
                            maxLength={300}
                            onSave={(value) => setRecord("photoCaptions", photo.evidenceId, value)}
                          />
                        ) : (
                          <p className="break-all">{caption || photo.fileName}</p>
                        )}
                        {editor ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-pressed={left}
                            onClick={() =>
                              set({
                                hiddenPhotos: left
                                  ? edits.hiddenPhotos?.filter((id) => id !== photo.evidenceId)
                                  : [...(edits.hiddenPhotos ?? []), photo.evidenceId],
                              })
                            }
                          >
                            {left ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                            {left ? "Include photo" : "Leave photo out"}
                            <span className="sr-only"> {photo.fileName}</span>
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {editor ? (
          <section aria-label="Next steps" className="space-y-2 pt-6">
            <h3 className="text-base font-semibold text-slate-900">Next steps</h3>
            <EditableText
              label="Next steps"
              value={edits.closing}
              placeholder="Add what comes next, or a closing note (optional)"
              maxLength={4000}
              onSave={(value) => set({ closing: value || undefined })}
              className="text-sm text-slate-700"
            />
          </section>
        ) : edits.closing ? (
          <section className="space-y-2 pt-6 print:break-inside-avoid">
            <h3 className="text-base font-semibold text-slate-900">Next steps</h3>
            <p className="whitespace-pre-line text-sm text-slate-700">{edits.closing}</p>
          </section>
        ) : null}
      </div>
    </article>
  );
}
