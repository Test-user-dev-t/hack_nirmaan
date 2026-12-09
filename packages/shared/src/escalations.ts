import { z } from "zod";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";
import { teamRoleSchema, type TeamRole } from "./teams";

export const ESCALATION_STATUSES = ["OPEN", "RESOLVED"] as const;
export const escalationStatusSchema = z.enum(ESCALATION_STATUSES);
export type EscalationStatus = z.infer<typeof escalationStatusSchema>;

export const ESCALATION_LINK_TYPES = ["ACTIVITY", "CHANGE_REQUEST", "INTERACTION", "MILESTONE", "REPORT", "SUBMISSION"] as const;
export const escalationLinkTypeSchema = z.enum(ESCALATION_LINK_TYPES);
export type EscalationLinkType = z.infer<typeof escalationLinkTypeSchema>;

export function canTransitionEscalation(from: EscalationStatus, to: EscalationStatus): boolean {
  return from === "OPEN" && to === "RESOLVED";
}

export const createEscalationSchema = z.strictObject({
  againstRole: teamRoleSchema,
  linkedType: escalationLinkTypeSchema.nullish(),
  linkedId: idSchema.nullish(),
  reason: requiredText("Reason", 4000),
}).refine(({ linkedType, linkedId }) => (linkedType == null) === (linkedId == null), {
  path: ["linkedId"],
  message: "Provide both the linked record type and its ID.",
});

export const resolveEscalationSchema = z.strictObject({
  resolution: requiredText("Resolution", 4000),
});

export const escalationListQuerySchema = pageQuerySchema.omit({ q: true }).extend({
  projectId: idSchema.optional(),
  status: escalationStatusSchema.optional(),
}).strict();

export type CreateEscalationInput = z.input<typeof createEscalationSchema>;
export type ResolveEscalationInput = z.input<typeof resolveEscalationSchema>;

export interface EscalationDto {
  id: string;
  projectId: string;
  raisedById: string;
  againstRole: TeamRole;
  linkedType: EscalationLinkType | null;
  linkedId: string | null;
  reason: string;
  status: EscalationStatus;
  resolvedById: string | null;
  resolution: string | null;
  resolvedAt: string | null;
  createdAt: string;
}
