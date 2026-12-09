import { z } from "zod";
import { idSchema, requiredText } from "./projects";
import { reportCadenceSchema } from "./report-workflow";
import { inrAmountSchema, targetQuantitySchema, workflowTimestampSchema } from "./workflow-fields";

const timelineSchema = z.strictObject({
  startDate: z.iso.date(),
  endDate: z.iso.date(),
}).refine((data) => data.endDate >= data.startDate, {
  path: ["endDate"],
  message: "End date cannot be before the start date.",
});

const milestoneSchema = z.strictObject({
  key: idSchema,
  title: requiredText("Milestone", 200),
  targetDate: z.iso.date(),
});

const lineItemSchema = z.strictObject({
  milestoneKey: idSchema,
  title: requiredText("Line item", 200),
  ownerId: idSchema.optional(),
  startDate: z.iso.date(),
  dueDate: z.iso.date(),
  budgetAmount: inrAmountSchema,
}).refine((item) => item.dueDate >= item.startDate, {
  path: ["dueDate"],
  message: "Due date cannot be before the start date.",
});

const cashflowInstalmentSchema = z.strictObject({
  label: requiredText("Instalment", 200),
  amount: inrAmountSchema,
  dueOn: z.iso.date(),
});

export const proposalParamsSchema = z.strictObject({ id: idSchema });
export const proposalExportQuerySchema = z.strictObject({
  format: z.enum(["pdf", "docx"]),
  versionId: idSchema.optional(),
});
export const markProposalSentSchema = z.strictObject({
  versionId: idSchema,
  sentToDonorAt: workflowTimestampSchema,
});

export const createProposalVersionSchema = z.strictObject({
  needAssessment: requiredText("Need assessment", 12000),
  objectives: requiredText("Objectives", 12000),
  targetValue: targetQuantitySchema,
  unit: requiredText("Unit", 50),
  milestones: z.array(milestoneSchema).max(100),
  lineItems: z.array(lineItemSchema).max(250),
  budget: inrAmountSchema,
  cashflow: z.array(cashflowInstalmentSchema).max(100),
  timeline: timelineSchema,
  cadence: reportCadenceSchema,
}).superRefine((data, ctx) => {
  const milestoneKeys = new Set<string>();
  for (const [index, milestone] of data.milestones.entries()) {
    if (milestoneKeys.has(milestone.key)) {
      ctx.addIssue({ code: "custom", path: ["milestones", index, "key"], message: "Use a unique milestone key." });
    }
    milestoneKeys.add(milestone.key);
  }
  for (const [index, item] of data.lineItems.entries()) {
    if (!milestoneKeys.has(item.milestoneKey)) {
      ctx.addIssue({ code: "custom", path: ["lineItems", index, "milestoneKey"], message: "Choose a milestone in this proposal." });
    }
  }
});

export type CreateProposalVersionInput = z.input<typeof createProposalVersionSchema>;
export type MarkProposalSentInput = z.input<typeof markProposalSentSchema>;

export interface ProposalVersionDto extends z.output<typeof createProposalVersionSchema> {
  id: string;
  proposalId: string;
  versionNo: number;
  createdById: string;
  createdAt: string;
  sentToDonorAt: string | null;
  sentById: string | null;
}

export interface ProposalDto {
  id: string;
  opportunityId: string;
  createdAt: string;
  versions: ProposalVersionDto[];
}
