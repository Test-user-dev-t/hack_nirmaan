import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";

export const ESCALATION_STATUSES = ["OPEN", "RESOLVED"] as const;
export const escalationStatusSchema = z.enum(ESCALATION_STATUSES);
export type EscalationStatus = z.infer<typeof escalationStatusSchema>;

export const escalationAgainstRoleSchema = z.enum(["partnership", "ops"]);
export const escalationRecordTypeSchema = z.enum([
  "ACTIVITY", "CHANGE_REQUEST", "INTERACTION", "MILESTONE", "REPORT", "SUBMISSION", "TASK",
]);
export type EscalationRecordType = z.infer<typeof escalationRecordTypeSchema>;

const linkedRecordSchema = z.strictObject({
  type: escalationRecordTypeSchema,
  id: idSchema,
});

export const escalationParamsSchema = z.strictObject({ id: idSchema });
export const escalationQuerySchema = pageQuerySchema.extend({
  projectId: idSchema.optional(),
  status: escalationStatusSchema.optional(),
}).strict();

export const createEscalationSchema = z.strictObject({
  projectId: idSchema,
  againstRole: escalationAgainstRoleSchema,
  linkedRecord: linkedRecordSchema.optional(),
  reason: requiredText("Reason", 2000),
});

export const resolveEscalationSchema = z.strictObject({
  resolution: requiredText("Resolution", 2000),
});

export type CreateEscalationInput = z.input<typeof createEscalationSchema>;
export type ResolveEscalationInput = z.input<typeof resolveEscalationSchema>;

export interface EscalationDto extends Omit<CreateEscalationInput, "linkedRecord"> {
  id: string;
  raisedById: string;
  linkedRecord: z.output<typeof linkedRecordSchema> | null;
  status: EscalationStatus;
  resolvedById: string | null;
  resolution: string | null;
  resolvedAt: string | null;
  createdAt: string;
}
