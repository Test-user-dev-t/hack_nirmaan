import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { createProjectSchema, idSchema, requiredText } from "./projects";
import { inrAmountSchema, targetQuantitySchema } from "./workflow-fields";

export const OPPORTUNITY_STATUSES = [
  "REQUIREMENT", "FEASIBILITY", "NEGOTIATION", "PROPOSAL_SENT", "APPROVED", "DECLINED", "CONVERTED",
] as const;
export const opportunityStatusSchema = z.enum(OPPORTUNITY_STATUSES);
export type OpportunityStatus = z.infer<typeof opportunityStatusSchema>;

const periodMonthsSchema = z.int().min(1).max(2_147_483_647);

export const opportunityParamsSchema = z.strictObject({ id: idSchema });
export const feasibilityRoundParamsSchema = z.strictObject({ id: idSchema });
export const opportunityQuerySchema = pageQuerySchema.extend({
  status: opportunityStatusSchema.optional(),
  partnerId: idSchema.optional(),
}).strict();

export const createOpportunitySchema = z.strictObject({
  partnerId: idSchema,
  programTemplateId: idSchema,
  title: requiredText("Title", 200),
  region: requiredText("Region", 200),
  targetSummary: requiredText("Target summary", 2000),
  targetValue: targetQuantitySchema,
  unit: requiredText("Unit", 50),
  periodMonths: periodMonthsSchema,
});

export const updateOpportunitySchema = createOpportunitySchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Provide at least one field to update."
);

export const askFeasibilitySchema = z.strictObject({
  requestedFromId: idSchema,
  askNote: requiredText("Plan of action request", 2000),
});

export const respondFeasibilitySchema = z.strictObject({
  feasibleTarget: targetQuantitySchema,
  resourcesNeeded: requiredText("Resources needed", 2000),
  budgetEstimate: inrAmountSchema,
  timelineMonths: periodMonthsSchema,
  response: requiredText("Response", 4000),
});

export const convertOpportunitySchema = z.strictObject({
  code: createProjectSchema.shape.code,
  grantId: idSchema.optional(),
});

export type CreateOpportunityInput = z.input<typeof createOpportunitySchema>;
export type UpdateOpportunityInput = z.input<typeof updateOpportunitySchema>;
export type AskFeasibilityInput = z.input<typeof askFeasibilitySchema>;
export type RespondFeasibilityInput = z.input<typeof respondFeasibilitySchema>;
export type ConvertOpportunityInput = z.input<typeof convertOpportunitySchema>;

export interface OpportunityDto extends CreateOpportunityInput {
  id: string;
  ownerId: string;
  status: OpportunityStatus;
  convertedProjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeasibilityRoundDto extends AskFeasibilityInput {
  id: string;
  opportunityId: string;
  round: number;
  askedById: string;
  createdAt: string;
  respondedById: string | null;
  feasibleTarget: string | null;
  resourcesNeeded: string | null;
  budgetEstimate: string | null;
  timelineMonths: number | null;
  response: string | null;
  respondedAt: string | null;
}
