import {
  cellText,
  formatDate,
  reportTables,
  type ReportData,
  type ReportPhoto,
} from "@nirman/shared";

/** A report on screen: the same tables the PDF and Excel files use. */
export function ReportView({ data, photos }: { data: ReportData; photos: ReportPhoto[] }) {
  return (
    <div className="space-y-6 text-sm">
      <div className="space-y-1">
        <p className="text-lg font-semibold">
          {data.project.code} · {data.project.name}
        </p>
        <p>
          Reporting period: {formatDate(data.period.start)} to {formatDate(data.period.end)}
        </p>
        <p className="text-slate-600">
          Based on {data.approvedSubmissions} approved update(s) in the period. Figures are totals; no personal data is
          included.
        </p>
      </div>
      {reportTables(data).map((table) => (
        <section key={table.key} className="space-y-2">
          <h3 className="font-semibold">{table.title}</h3>
          {table.rows.length === 0 ? (
            <p className="text-slate-600">{table.empty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left">
                <thead className="text-xs text-slate-500">
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column} scope="col" className="py-1 pr-3 font-medium">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, r) => (
                    <tr key={r} className="border-t border-slate-200 align-top">
                      {row.map((cell, i) => (
                        <td key={i} className={`py-1 pr-3 ${typeof cell === "string" ? "" : "text-right tabular-nums"}`}>
                          {cellText(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      <section className="space-y-2">
        <h3 className="font-semibold">Photos (shared with consent)</h3>
        {photos.length === 0 ? (
          <p className="text-slate-600">No photos with consent in this period.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {photos.map((photo) => (
              <li key={photo.evidenceId} className="overflow-hidden rounded-md border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.readUrl} alt={photo.fileName} className="h-32 w-full object-cover" />
                <p className="break-all p-2 text-xs">{photo.fileName}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
