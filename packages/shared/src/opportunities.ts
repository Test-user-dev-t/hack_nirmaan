import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { createProjectSchema, decimalField, idSchema, requiredText } from "./projects";

export const OPPORTUNITY_STATUSES = [
  "REQUIREMENT", "FEASIBILITY", "NEGOTIATION", "PROPOSAL_SENT", "APPROVED", "DECLINED", "CONVERTED",
] as const;
export const opportunityStatusSchema = z.enum(OPPORTUNITY_STATUSES);
export type OpportunityStatus = z.infer<typeof opportunityStatusSchema>;

const transitions: Record<OpportunityStatus, readonly OpportunityStatus[]> = {
  REQUIREMENT: ["FEASIBILITY"],
  FEASIBILITY: ["NEGOTIATION"],
  NEGOTIATION: ["FEASIBILITY", "PROPOSAL_SENT"],
  PROPOSAL_SENT: ["APPROVED", "DECLINED"],
  APPROVED: ["CONVERTED"],
  DECLINED: [],
  CONVERTED: [],
};

export function canTransitionOpportunity(from: OpportunityStatus, to: OpportunityStatus): boolean {
  return transitions[from].includes(to);
}

const months = z.number().int().positive().max(2147483647);
export const createOpportunitySchema = z.strictObject({
  partnerId: idSchema,
  programTemplateId: idSchema.nullish(),
  title: requiredText("Title", 200),
  region: requiredText("Region", 200),
  targetSummary: requiredText("Target summary", 2000),
  targetValue: decimalField("Target", 14, 4).nullish(),
  unit: requiredText("Unit", 50).nullish(),
  periodMonths: months,
});

export const updateOpportunitySchema = createOpportunitySchema.partial().refine(
  (input) => Object.keys(input).length > 0,
  { message: "Change at least one opportunity field." }
);

export const opportunityListQuerySchema = pageQuerySchema.extend({
  partnerId: idSchema.optional(),
  status: opportunityStatusSchema.optional(),
}).strict();

export const askFeasibilitySchema = z.strictObject({
  assignedToId: idSchema,
  askNote: requiredText("Ask", 4000),
});

export const respondToFeasibilitySchema = z.strictObject({
  feasibleTarget: decimalField("Feasible target", 14, 4).nullish(),
  resourcesNeeded: requiredText("Resources needed", 4000).nullish(),
  budgetEstimate: decimalField("Budget estimate", 12, 2).nullish(),
  timelineMonths: months.nullish(),
  response: requiredText("Response", 4000),
});

export type CreateOpportunityInput = z.input<typeof createOpportunitySchema>;
export type UpdateOpportunityInput = z.input<typeof updateOpportunitySchema>;
export type AskFeasibilityInput = z.input<typeof askFeasibilitySchema>;
export type RespondToFeasibilityInput = z.input<typeof respondToFeasibilitySchema>;

export interface OpportunityDto {
  id: string;
  partnerId: string;
  programTemplateId: string | null;
  title: string;
  region: string;
  targetSummary: string;
  targetValue: string | null;
  unit: string | null;
  periodMonths: number;
  status: OpportunityStatus;
  ownerId: string;
  convertedProjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeasibilityRoundDto {
  id: string;
  opportunityId: string;
  round: number;
  askedById: string;
  assignedToId: string;
  askNote: string;
  respondedById: string | null;
  feasibleTarget: string | null;
  resourcesNeeded: string | null;
  budgetEstimate: string | null;
  timelineMonths: number | null;
  response: string | null;
  respondedAt: string | null;
  createdAt: string;
}

/** Funding and dates come from the approved proposal; an existing grant may be selected. */
export const convertOpportunitySchema = z.strictObject({
  code: createProjectSchema.shape.code,
  memberIds: createProjectSchema.shape.memberIds,
  grantId: idSchema.optional(),
});
export type ConvertOpportunityInput = z.input<typeof convertOpportunitySchema>;
