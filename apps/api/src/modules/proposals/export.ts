import { createElement as h } from "react";
import { Document, Page, StyleSheet, Text, renderToBuffer } from "@react-pdf/renderer";
import { Document as WordDocument, HeadingLevel, Packer, Paragraph } from "docx";
import { formatDate, type ProposalVersionDto } from "@nirman/shared";
import { Prisma } from "@prisma/client";

interface ProposalDocument {
  title: string;
  donor: string;
  version: ProposalVersionDto;
}

const formatMoney = (value: string) => `INR ${new Prisma.Decimal(value).toFixed(2)}`;
const cadenceLabels = { MONTHLY: "Monthly", QUARTERLY: "Quarterly", YEARLY: "Yearly" };

function documentContent({ title, donor, version }: ProposalDocument) {
  const { needAssessment, objectives, milestones, lineItems, budget, cashflow, timeline, cadence } = version;
  const milestoneTitles = new Map(milestones.map(({ key, title }) => [key, title]));
  return {
    title,
    subtitle: `${donor} · Proposal version ${version.versionNo}`,
    sections: [
      { heading: "Need assessment", lines: needAssessment.split(/\r?\n/) },
      { heading: "Objectives and targets", lines: objectives.map(({ description, targetValue, unit }) =>
        targetValue ? `${description} — ${targetValue}${unit ? ` ${unit}` : ""}` : description) },
      { heading: "Milestones", lines: milestones.map(({ title, targetDate }) => `${title} — ${formatDate(targetDate)}`) },
      { heading: "Line items", lines: lineItems.map((item) =>
        `${item.title} (${milestoneTitles.get(item.milestoneKey)}) — ${formatDate(item.startDate)} to ${formatDate(item.dueDate)} — ${formatMoney(item.budgetAmount)}`) },
      { heading: "Budget and cash flow", lines: [
        `Total: ${formatMoney(budget)}`,
        ...cashflow.map(({ label, dueOn, amount }) => `${label} — ${formatDate(dueOn)} — ${formatMoney(amount)}`),
      ] },
      { heading: "Timeline", lines: [`${formatDate(timeline.startDate)} to ${formatDate(timeline.endDate)}`] },
      { heading: "Reporting cadence", lines: [`${cadenceLabels[cadence.frequency]}, day ${cadence.dayOfPeriod} of the reporting period`] },
    ],
  };
}

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#0f172a" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  heading: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
  line: { marginBottom: 4, lineHeight: 1.25 },
});

export function renderProposalPdf(input: ProposalDocument): Promise<Buffer> {
  const { title, subtitle, sections } = documentContent(input);
  const doc = h(Document, { title, author: "Nirmaan" },
    h(Page, { size: "A4", style: styles.page },
      h(Text, { style: styles.title }, title),
      h(Text, { style: styles.line }, subtitle),
      ...sections.flatMap(({ heading, lines }) => [
        h(Text, { key: heading, style: styles.heading, minPresenceAhead: 18 }, heading),
        ...lines.map((line, index) => h(Text, { key: `${heading}-${index}`, style: styles.line }, line)),
      ])
    )
  );
  return renderToBuffer(doc as Parameters<typeof renderToBuffer>[0]);
}

export function renderProposalDocx(input: ProposalDocument): Promise<Buffer> {
  const { title, subtitle, sections } = documentContent(input);
  const children = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
    new Paragraph({ text: subtitle, style: "Subtitle" }),
    ...sections.flatMap(({ heading, lines }) => [
      new Paragraph({ text: heading, heading: HeadingLevel.HEADING_1, keepNext: true }),
      ...lines.map((text) => new Paragraph({ text })),
    ]),
  ];
  return Packer.toBuffer(new WordDocument({ title, creator: "Nirmaan", sections: [{ children }] }));
}
