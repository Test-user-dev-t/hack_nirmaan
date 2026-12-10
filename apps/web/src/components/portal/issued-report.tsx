import { cellText, formatDate } from "@nirman/shared";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { PhotoGallery } from "./photo-gallery";
import type { IssuedReport } from "./types";

function ReportFigures({ section }: { section: IssuedReport["sections"][number] }) {
  if (!section.rows.length) return <p className="text-sm text-slate-600">{section.empty}</p>;
  return (
    <>
      <div className="hidden xl:block print:!block">
        <Table caption={section.title} density="compact" className="print:text-xs">
          <THead>
            <tr>{section.columns.map((column) => <TH key={column} className="whitespace-normal print:px-2">{column}</TH>)}</tr>
          </THead>
          <TBody>
            {section.rows.map((row, index) => (
              <TR key={index} className="print:break-inside-avoid">
                {row.map((cell, i) => i === 0 ? (
                  <TH scope="row" key={i} className="whitespace-normal text-sm font-medium normal-case text-slate-900 print:px-2">{cellText(cell)}</TH>
                ) : (
                  <TD key={i} className="align-top tabular-nums print:px-2">{cellText(cell)}</TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 xl:hidden print:!hidden">
        {section.rows.map((row, index) => (
          <li key={index} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-900">{cellText(row[0])}</p>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {section.columns.slice(1).map((column, i) => {
                const value = cellText(row[i + 1]);
                return value ? (
                  <div key={column}>
                    <dt className="text-xs text-slate-600">{column}</dt>
                    <dd className="text-slate-900 tabular-nums">{value}</dd>
                  </div>
                ) : null;
              })}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

export function IssuedReportContent({ report }: { report: IssuedReport }) {
  return (
    <article className="min-w-0 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 leading-relaxed text-slate-800 shadow-card [overflow-wrap:anywhere] sm:px-8 print:rounded-none print:border-0 print:p-0 print:!bg-white print:!text-black print:shadow-none print:[&_*]:!text-black">
      <header className="space-y-3 py-6 print:break-after-avoid">
        <p className="font-semibold text-indigo-700 [[data-theme=dark]_&]:text-indigo-200 print:text-black">{report.projectName}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{report.title}</h1>
        <p className="text-sm text-slate-600">{formatDate(report.period.start)} to {formatDate(report.period.end)} · Version {report.versionNo} · Issued {formatDate(report.issuedOn)}</p>
        <p className="text-sm text-slate-600">{report.approvedSubmissions} verified {report.approvedSubmissions === 1 ? "update" : "updates"} in this period</p>
        {report.description ? <p className="max-w-prose text-sm">{report.description}</p> : null}
        {report.summary ? <p className="max-w-prose whitespace-pre-line pt-2">{report.summary}</p> : null}
      </header>
      {report.sections.map((section) => (
        <section key={section.key} className="space-y-3 py-5">
          <h2 className="text-lg font-semibold text-slate-900 print:break-after-avoid">{section.title}</h2>
          {section.note ? <p className="whitespace-pre-line text-sm">{section.note}</p> : null}
          <ReportFigures section={section} />
          {section.key === "kpis" && Object.keys(report.kpiComments).length ? (
            <ul className="space-y-2 text-sm">
              {Object.entries(report.kpiComments).map(([name, comment]) => (
                <li key={name}><strong>{name}</strong> · {comment}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      {report.photos ? (
        <section className="space-y-3 py-5">
          <h2 className="text-lg font-semibold text-slate-900 print:break-after-avoid">Photos shared with consent</h2>
          {report.photos.note ? <p className="whitespace-pre-line text-sm">{report.photos.note}</p> : null}
          <PhotoGallery photos={report.photos.items} empty="No photos were shared with consent in this period." />
        </section>
      ) : null}
      {report.closing ? (
        <section className="space-y-3 py-5">
          <h2 className="text-lg font-semibold text-slate-900 print:break-after-avoid">Next steps</h2>
          <p className="max-w-prose whitespace-pre-line">{report.closing}</p>
        </section>
      ) : null}
    </article>
  );
}
