import { z } from "zod";
import {
  CHANGE_REQUEST_TYPES,
  DONOR_DECISION_OUTCOMES,
  INTERACTION_TYPES,
} from "./enums";
import { dateField, decimalField, idSchema, optionalText, requiredText } from "./projects";

const nullableId = idSchema.nullish().or(z.literal("")).transform((value) => value || null);
const positiveMoney = (label: string) =>
  decimalField(label, 12, 2).refine((value) => Number(value) > 0, `${label} must be more than 0.`);

export const opportunitySchema = z.object({
  partnerId: idSchema,
  programTemplateId: nullableId,
  title: requiredText("Requirement title", 200),
  region: requiredText("Region", 160),
  targetSummary: requiredText("Target", 2000),
  targetValue: decimalField("Target value", 14, 4).nullish(),
  unit: optionalText(80),
  periodMonths: z.number().int().min(1).max(600),
});

export const feasibilityAskSchema = z.object({
  askNote: requiredText("Plan-of-action request", 4000),
});

export const feasibilityResponseSchema = z.object({
  feasibleTarget: z.unknown().optional(),
  resourcesNeeded: requiredText("Resources needed", 3000),
  budgetEstimate: positiveMoney("Budget estimate"),
  timelineMonths: z.number().int().min(1).max(600),
  response: requiredText("Feasibility response", 4000),
});

export const proposalVersionSchema = z.object({
  needAssessment: requiredText("Need assessment", 8000),
  objectives: z.array(requiredText("Objective", 1000)).min(1).max(30),
  milestones: z.array(z.unknown()).max(100),
  lineItems: z.array(z.unknown()).max(500),
  budget: positiveMoney("Budget"),
  cashflow: z.array(z.unknown()).max(100),
  timeline: z.array(z.unknown()).max(100),
  cadence: z.enum(["MONTHLY", "QUARTERLY", "YEARLY"]),
});

export const donorDecisionSchema = z.object({
  outcome: z.enum(DONOR_DECISION_OUTCOMES),
  decidedOn: dateField("Decision date"),
  evidenceBlobKey: optionalText(500),
  note: optionalText(2000),
});

export const interactionSchema = z.object({
  projectId: nullableId,
  opportunityId: nullableId,
  activityId: nullableId,
  changeRequestId: nullableId,
  type: z.enum(INTERACTION_TYPES),
  occurredAt: z.iso.datetime(),
  participants: z.array(requiredText("Participant", 200)).max(100),
  summary: requiredText("Summary", 5000),
  attachmentBlobKeys: z.array(idSchema).max(20).default([]),
}).refine((value) => Boolean(value.projectId || value.opportunityId), {
  message: "Link the interaction to a project or opportunity.",
  path: ["projectId"],
});

export const changeRequestSchema = z.object({
  activityId: nullableId,
  type: z.enum(CHANGE_REQUEST_TYPES),
  reason: requiredText("Reason", 4000),
  requestedAmount: decimalField("Requested budget", 12, 2).nullish(),
  requestedDueDate: z.union([dateField("Requested due date"), z.literal("").transform(() => null)]).nullish(),
  attachmentBlobKey: optionalText(500),
});

export const escalationSchema = z.object({
  projectId: nullableId,
  linkedType: optionalText(80),
  linkedId: nullableId,
  againstRole: z.enum(["partnership", "ops"]),
  reason: requiredText("Escalation reason", 4000),
}).refine((value) => Boolean(value.projectId), {
  message: "Link the escalation to a project.",
  path: ["projectId"],
});

export const resolveEscalationSchema = z.object({
  resolution: requiredText("Resolution", 4000),
});

export type OpportunityInput = z.infer<typeof opportunitySchema>;
export type InteractionInput = z.infer<typeof interactionSchema>;
export type ChangeRequestInput = z.infer<typeof changeRequestSchema>;
