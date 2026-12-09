import {
  cellText,
  formatDate,
  reportTables,
  type ReportData,
  type ReportPhoto,
} from "@nirman/shared";
import { TBody, TD, TH, THead, TR, Table, numeric } from "@/components/ui/table";

/** A report on screen: the same tables the PDF and Excel files use, styled like a printed sheet. */
export function ReportView({ data, photos, preview = false }: { data: ReportData; photos: ReportPhoto[]; preview?: boolean }) {
  const order = ["kpis", "funding", "money", "spending", "notes", "milestones"];
  const tables = reportTables(data).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const funders = [...new Set(data.funding.map((row) => row.partner))];
  const completed = data.milestones.filter((row) => row.status === "done").length;
  const Title = preview ? "h3" : "h2";
  const SectionTitle = preview ? "h4" : "h3";

  return (
    <article className="mx-auto max-w-4xl rounded-xl border border-stone-200 bg-white p-4 text-sm text-slate-800 sm:p-6 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="space-y-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-900">Nirmaan{funders.length ? ` · ${funders.join(" · ")}` : ""}</p>
          <Title className="text-2xl font-semibold tracking-tight text-slate-900">CSR impact report — {data.project.name}</Title>
          {data.project.description ? (
            <p className="max-w-3xl text-sm text-slate-600">{data.project.description}</p>
          ) : null}
        </div>

        <dl className="grid grid-cols-1 gap-4 rounded-lg border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2">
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
        </dl>
      </header>

      <section className="space-y-2 border-b border-slate-200 py-5">
        <SectionTitle className="text-base font-semibold">Executive summary</SectionTitle>
        <p>{data.approvedSubmissions === 0
          ? "No progress updates were approved for this reporting period."
          : `${data.approvedSubmissions} approved ${data.approvedSubmissions === 1 ? "update" : "updates"} in this reporting period.`}
          {data.milestones.length ? ` ${completed} of ${data.milestones.length} milestones complete by the end of the period.` : ""}
        </p>
      </section>

      <div className="divide-y divide-slate-200">
        {tables.map((table) => {
          const isNumericCol = table.columns.map((_, colIndex) =>
            table.rows.some((row) => typeof row[colIndex] !== "string")
          );
          return (
            <section key={table.key} className="space-y-3 py-6 print:break-inside-avoid">
              <SectionTitle className="text-base font-semibold text-slate-900">{table.title}</SectionTitle>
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
                            className={typeof cell === "string" && !isNumericCol[colIndex] ? "whitespace-pre-wrap break-words align-top" : `${numeric} align-top`}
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
          <SectionTitle className="text-base font-semibold text-slate-900">Approved photographic evidence</SectionTitle>
          {photos.length === 0 ? (
            <p className="text-sm text-slate-500">No photos with consent in this period.</p>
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
