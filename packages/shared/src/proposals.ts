import { z } from "zod";
import { decimalField, idSchema, requiredText } from "./projects";
import { reportCadenceSchema } from "./report-workflow";

const proposalObjectiveSchema = z.strictObject({
  description: requiredText("Objective", 2000),
  targetValue: decimalField("Target", 14, 4).optional(),
  unit: requiredText("Unit", 50).optional(),
});

const proposalMilestoneSchema = z.strictObject({
  key: idSchema,
  title: requiredText("Milestone title", 200),
  targetDate: z.iso.date(),
});

const proposalLineItemSchema = z.strictObject({
  milestoneKey: idSchema,
  title: requiredText("Line item title", 200),
  ownerId: idSchema.optional(),
  startDate: z.iso.date(),
  dueDate: z.iso.date(),
  budgetAmount: decimalField("Line item budget", 12, 2),
}).refine(({ startDate, dueDate }) => startDate <= dueDate, {
  path: ["dueDate"],
  message: "Due date must be on or after the start date.",
});

const proposalInstalmentSchema = z.strictObject({
  label: requiredText("Instalment label", 200),
  dueOn: z.iso.date(),
  amount: decimalField("Instalment amount", 12, 2),
});

const proposalTimelineSchema = z.strictObject({
  startDate: z.iso.date(),
  endDate: z.iso.date(),
}).refine(({ startDate, endDate }) => startDate <= endDate, {
  path: ["endDate"],
  message: "End date must be on or after the start date.",
});

/** Dates in embedded JSON stay date-only strings for export and conversion. */
export const proposalVersionSchema = z.strictObject({
  needAssessment: requiredText("Need assessment", 8000),
  objectives: z.array(proposalObjectiveSchema).min(1).max(100),
  milestones: z.array(proposalMilestoneSchema).max(100),
  lineItems: z.array(proposalLineItemSchema).max(500),
  budget: decimalField("Proposal budget", 12, 2),
  cashflow: z.array(proposalInstalmentSchema).max(100),
  timeline: proposalTimelineSchema,
  cadence: reportCadenceSchema,
}).superRefine(({ milestones, lineItems }, context) => {
  const keys = new Set(milestones.map(({ key }) => key));
  if (keys.size !== milestones.length) {
    context.addIssue({ code: "custom", path: ["milestones"], message: "Milestone keys must be unique." });
  }
  lineItems.forEach(({ milestoneKey }, index) => {
    if (!keys.has(milestoneKey)) {
      context.addIssue({
        code: "custom",
        path: ["lineItems", index, "milestoneKey"],
        message: "Choose a milestone in this proposal.",
      });
    }
  });
});

export const proposalExportQuerySchema = z.strictObject({ format: z.enum(["pdf", "docx"]) });
export const markProposalSentSchema = z.strictObject({
  sentToDonorAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
});
export type MarkProposalSentInput = z.input<typeof markProposalSentSchema>;

export type ProposalVersionInput = z.input<typeof proposalVersionSchema>;

export interface ProposalDto {
  id: string;
  opportunityId: string;
  createdById: string;
  createdAt: string;
}

export interface ProposalVersionDto extends z.output<typeof proposalVersionSchema> {
  id: string;
  proposalId: string;
  versionNo: number;
  createdById: string;
  createdAt: string;
  sentToDonorAt: string | null;
  sentById: string | null;
}
