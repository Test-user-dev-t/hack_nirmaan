import { createElement as h } from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ProposalVersionDto } from "@nirman/shared";
import { renderDocx } from "./docx";

export interface ProposalExport {
  mime: string;
  filename: string;
  bytes: Buffer;
}

function proposalSections(version: ProposalVersionDto) {
  const milestoneTitles = new Map(version.milestones.map(({ key, title }) => [key, title]));
  return [
    { heading: "Need assessment", lines: [version.needAssessment] },
    { heading: "Objectives and targets", lines: [version.objectives, `Target: ${version.targetValue} ${version.unit}`] },
    {
      heading: "Milestones",
      lines: version.milestones.map((milestone) => `${milestone.title} | ${milestone.targetDate}`),
    },
    {
      heading: "Line items",
      lines: version.lineItems.map((item) =>
        `${item.title} | ${milestoneTitles.get(item.milestoneKey)} | ${item.startDate} to ${item.dueDate} | INR ${item.budgetAmount}`),
    },
    {
      heading: "Budget and cash flow",
      lines: [`Total budget: INR ${version.budget}`,
        ...version.cashflow.map((item) => `${item.label} | ${item.dueOn} | INR ${item.amount}`)],
    },
    { heading: "Timeline", lines: [`${version.timeline.startDate} to ${version.timeline.endDate}`] },
    { heading: "Reporting cadence", lines: [
      `${version.cadence.frequency.toLowerCase()} reports, due on day ${version.cadence.dayOfPeriod} of the month after the period closes.`,
    ] },
  ].map((section) => ({ ...section, lines: section.lines.length ? section.lines : ["None planned."] }));
}

const styles = StyleSheet.create({
  page: { padding: 40, color: "#0f172a", fontFamily: "Helvetica", fontSize: 10, lineHeight: 1.35 },
  title: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  subtitle: { marginBottom: 10, color: "#475569" },
  heading: { marginTop: 12, marginBottom: 4, fontSize: 12, fontFamily: "Helvetica-Bold" },
  line: { marginBottom: 4 },
});

export async function renderProposal(
  opportunityTitle: string, donorName: string, version: ProposalVersionDto, format: "pdf" | "docx"
): Promise<ProposalExport> {
  const title = `Proposal for ${opportunityTitle}`;
  const subtitle = `${donorName} | Version ${version.versionNo}`;
  const sections = proposalSections(version);
  const filename = `proposal-v${version.versionNo}.${format}`;
  if (format === "docx") {
    return {
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      filename,
      bytes: renderDocx(title, subtitle, sections),
    };
  }

  const document = h(Document, { title, author: "Nirmaan" },
    h(Page, { size: "A4", style: styles.page },
      h(Text, { style: styles.title }, title),
      h(Text, { style: styles.subtitle }, subtitle),
      ...sections.map((section) => h(View, { key: section.heading },
        h(Text, { style: styles.heading, minPresenceAhead: 20 }, section.heading),
        ...section.lines.map((line, index) => h(Text, { key: index, style: styles.line }, line))
      ))
    )
  );
  const bytes = await renderToBuffer(document as Parameters<typeof renderToBuffer>[0]);
  return { mime: "application/pdf", filename, bytes };
}
