import {
  cellText,
  formatDate,
  reportTables,
  type ReportData,
  type ReportPhoto,
} from "@nirman/shared";
import { ReportStory } from "./report-story";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";

/** A report on screen: the same tables the PDF and Excel files use, styled like a printed sheet. */
export function ReportView({ data, photos }: { data: ReportData; photos: ReportPhoto[] }) {
  const tables = reportTables(data);

  return (
    <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-800 shadow-card sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="space-y-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Donor progress report</p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{data.project.name}</h2>
          {data.project.description ? (
            <p className="max-w-3xl text-sm text-slate-600">{data.project.description}</p>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-nirmaan-blue">Project code</dt>
            <dd className="mt-1 font-medium text-slate-900">{data.project.code}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-nirmaan-blue">Reporting period</dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">
              {formatDate(data.period.start)} to {formatDate(data.period.end)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-nirmaan-blue">Approved updates</dt>
            <dd className="mt-1 font-medium text-slate-900 tabular-nums">{data.approvedSubmissions} in period</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-nirmaan-blue">Privacy</dt>
            <dd className="mt-1 font-medium text-slate-900">Aggregate totals only</dd>
          </div>
        </dl>
      </header>

      <div className="pt-6">
        <ReportStory data={data} />
      </div>

      <div className="divide-y divide-slate-200">
        {tables.map((table) => {
          const isNumericCol = table.columns.map((_, colIndex) =>
            table.rows.some((row) => typeof row[colIndex] !== "string")
          );
          return (
            <section key={table.key} className="space-y-3 py-6 print:break-inside-avoid">
              <h3 className="text-base font-semibold text-slate-900">{table.title}</h3>
              {table.rows.length === 0 ? (
                <p className="text-sm text-nirmaan-blue">{table.empty}</p>
              ) : (
                <Table caption={table.title} keyboardScroll>
                  <THead>
                    <tr>
                      {table.columns.map((column, colIndex) => (
                        <TH key={column} className={isNumericCol[colIndex] ? `${numeric} text-nirmaan-blue` : "text-nirmaan-blue"}>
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
            </section>
          );
        })}

        <section className="space-y-3 pt-6 print:break-inside-avoid">
          <h3 className="text-base font-semibold text-slate-900">Photos (shared with consent)</h3>
          {photos.length === 0 ? (
            <p className="text-sm text-nirmaan-blue">No photos with consent in this period.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {photos.map((photo) => (
                <li key={photo.evidenceId} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.readUrl} alt={photo.fileName} className="h-36 w-full object-cover" />
                  <p className="break-all px-3 py-2 text-xs text-slate-600">{photo.fileName}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  );
}
