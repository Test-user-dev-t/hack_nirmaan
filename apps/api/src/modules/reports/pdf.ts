import { createElement as h, type ReactElement } from "react";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { cellText, formatDate, reportTables, type ReportData, type ReportMeta, type ReportTable, type ReportTableOptions } from "@nirman/shared";

/** Photo bytes for the PDF, by evidence id. React PDF can draw JPEG and PNG only. */
export type ReportImages = Map<string, { data: Buffer; format: "png" | "jpg" }>;

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  subtitle: { fontSize: 11, marginBottom: 2 },
  muted: { color: "#475569" },
  section: { marginTop: 16 },
  heading: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#cbd5e1", paddingVertical: 3 },
  head: { fontFamily: "Helvetica-Bold", color: "#334155" },
  cell: { paddingRight: 4 },
  number: { textAlign: "right", paddingRight: 6 },
  photos: { flexDirection: "row", flexWrap: "wrap" },
  photo: { width: "48%", marginRight: "2%", marginBottom: 8 },
  image: { width: "100%", height: 150, objectFit: "cover" },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 8, color: "#64748b", flexDirection: "row", justifyContent: "space-between" },
});

export function renderReportTable(section: ReportTable): ReactElement {
  const total = section.widths.reduce((sum, width) => sum + width, 0);
  const width = (index: number) => `${((section.widths[index] ?? 1) / total) * 100}%`;
  const header = h(
    View,
    { style: [styles.row, styles.head], fixed: true },
    ...section.columns.map((column, i) => h(Text, { key: column, style: [styles.cell, { width: width(i) }] }, column))
  );
  const body = section.rows.length
    ? section.rows.map((row, r) =>
        h(
          View,
          { key: r, style: styles.row, wrap: false },
          ...row.map((cell, i) =>
            h(Text, { key: i, style: [typeof cell === "string" ? styles.cell : styles.number, { width: width(i) }] }, cellText(cell))
          )
        )
      )
    : [h(Text, { key: "empty", style: styles.muted }, section.empty)];
  return h(View, { key: section.key, style: styles.section }, h(Text, { style: styles.heading }, section.title), header, ...body);
}

function photos(data: ReportData, images: ReportImages): ReactElement {
  const items = data.photos.map((photo) => {
    const image = images.get(photo.evidenceId);
    return h(
      View,
      { key: photo.evidenceId, style: styles.photo, wrap: false },
      image ? h(Image, { style: styles.image, src: image }) : h(Text, { style: styles.muted }, "(This photo format cannot be shown in a PDF.)"),
      h(Text, { style: styles.muted }, photo.fileName)
    );
  });
  return h(
    View,
    { style: styles.section },
    h(Text, { style: styles.heading }, "Photos (shared with consent)"),
    items.length ? h(View, { style: styles.photos }, ...items) : h(Text, { style: styles.muted }, "No photos with consent in this period.")
  );
}

export function reportDocument(data: ReportData, meta: ReportMeta, images: ReportImages, options: ReportTableOptions = {}): ReactElement {
  const version = meta.versionNo === null ? "Preview" : `Version ${meta.versionNo}`;
  return h(
    Document,
    { title: `${data.project.code} progress report`, author: "Nirmaan" },
    h(
      Page,
      { size: "A4", style: styles.page },
      h(Text, { style: styles.title }, "Progress report"),
      h(Text, { style: styles.subtitle }, `${data.project.code} - ${data.project.name}`),
      h(Text, { style: styles.subtitle }, `Reporting period: ${formatDate(data.period.start)} to ${formatDate(data.period.end)}`),
      h(
        Text,
        { style: styles.muted },
        `${version}. Generated ${formatDate(meta.generatedAt)}${meta.generatedByName ? ` by ${meta.generatedByName}` : ""}. ` +
          `Based on ${data.approvedSubmissions} approved update(s) in the period. Figures are totals; no personal data is included.`
      ),
      data.project.description ? h(Text, { style: [styles.section, styles.muted] }, data.project.description) : null,
      ...reportTables(data, options).map(renderReportTable),
      photos(data, images),
      h(
        View,
        { style: styles.footer, fixed: true },
        h(Text, null, `${data.project.code} - ${version}`),
        h(Text, { render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `Page ${pageNumber} of ${totalPages}` })
      )
    )
  );
}

export function renderReportPdf(data: ReportData, meta: ReportMeta, images: ReportImages, options: ReportTableOptions = {}): Promise<Buffer> {
  return renderToBuffer(reportDocument(data, meta, images, options) as Parameters<typeof renderToBuffer>[0]);
}
