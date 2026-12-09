import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";
import { blobKeySchema, workflowTimestampSchema } from "./workflow-fields";

export const INTERACTION_TYPES = ["CALL", "WHATSAPP", "EMAIL", "MEETING", "NOTE"] as const;
export const interactionTypeSchema = z.enum(INTERACTION_TYPES);
export type InteractionType = z.infer<typeof interactionTypeSchema>;

const interactionFields = {
  type: interactionTypeSchema,
  occurredAt: workflowTimestampSchema,
  participants: z.array(requiredText("Participant", 200)).max(50).default([]),
  summary: requiredText("Summary", 4000),
  attachments: z.array(blobKeySchema).max(20).default([]),
  mentionedUserIds: z.array(idSchema).max(50).default([]).transform((ids) => [...new Set(ids)]),
};

export const createInteractionSchema = z.union([
  z.strictObject({
    ...interactionFields,
    projectId: idSchema,
    activityId: idSchema.optional(),
    changeRequestId: idSchema.optional(),
  }),
  z.strictObject({ ...interactionFields, opportunityId: idSchema }),
]);

export const interactionParamsSchema = z.strictObject({ id: idSchema });
export const projectInteractionParamsSchema = z.strictObject({ projectId: idSchema });
export const opportunityInteractionParamsSchema = z.strictObject({ opportunityId: idSchema });
export const interactionQuerySchema = pageQuerySchema.extend({
  type: interactionTypeSchema.optional(),
  activityId: idSchema.optional(),
  changeRequestId: idSchema.optional(),
}).strict();

export type CreateInteractionInput = z.input<typeof createInteractionSchema>;

export interface InteractionAckDto {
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
  acknowledgements: InteractionAckDto[];
}
