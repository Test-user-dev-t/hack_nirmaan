import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";
import { readUrlQuerySchema } from "./storage";

export const INTERACTION_TYPES = ["CALL", "WHATSAPP", "EMAIL", "MEETING", "NOTE"] as const;
export const interactionTypeSchema = z.enum(INTERACTION_TYPES);
export type InteractionType = z.infer<typeof interactionTypeSchema>;

export const createInteractionSchema = z.strictObject({
  projectId: idSchema.nullish(),
  opportunityId: idSchema.nullish(),
  activityId: idSchema.nullish(),
  changeRequestId: idSchema.nullish(),
  type: interactionTypeSchema,
  occurredAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  participants: z.array(requiredText("Participant", 200)).max(100).default([]),
  summary: requiredText("Summary", 8000),
  attachments: z.array(readUrlQuerySchema.shape.blobName).max(20).default([]),
  acknowledgeUserIds: z.array(idSchema).max(100).default([]).transform((ids) => [...new Set(ids)]),
}).refine(({ projectId, opportunityId }) => projectId != null || opportunityId != null, {
  path: ["projectId"],
  message: "Choose a project or an opportunity.",
}).refine(({ projectId, activityId, changeRequestId }) => projectId != null || (!activityId && !changeRequestId), {
  path: ["projectId"],
  message: "Choose a project before linking a line item or change request.",
});

const interactionTimeFilter = z.iso.datetime({ offset: true }).transform((value) => new Date(value)).optional();

export const interactionListQuerySchema = pageQuerySchema.omit({ q: true }).extend({
  projectId: idSchema.optional(),
  opportunityId: idSchema.optional(),
  type: interactionTypeSchema.optional(),
  from: interactionTimeFilter,
  to: interactionTimeFilter,
}).strict().refine(({ from, to }) => !from || !to || from <= to, {
  path: ["to"],
  message: "End time must be on or after the start time.",
});

export type CreateInteractionInput = z.input<typeof createInteractionSchema>;

export interface InteractionAckDto {
  id: string;
  interactionId: string;
  userId: string;
  requiredAt: string;
  acknowledgedAt: string | null;
}

export interface InteractionDto {
  id: string;
  projectId: string | null;
  opportunityId: string | null;
  activityId: string | null;
  changeRequestId: string | null;
  type: InteractionType;
  occurredAt: string;
  participants: string[];
  summary: string;
  attachments: string[];
  authorId: string;
  createdAt: string;
  acks: InteractionAckDto[];
}
