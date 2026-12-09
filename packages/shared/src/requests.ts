import { z } from "zod";
import { dateField, decimalField, idSchema, requiredText } from "./projects";
import type { Role } from "./roles";

export const changeRequestKindSchema = z.enum(["EXTRA_FUNDS", "TIMELINE_EXTENSION", "RESOURCE", "OTHER"]);
export const requestDecisionValueSchema = z.enum(["APPROVED", "REJECTED"]);
export const requestStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);

export const changeRequestQuerySchema = z.object({
  status: requestStatusSchema.or(z.literal("")).optional(),
  projectId: idSchema.or(z.literal("")).optional(),
});

export const createChangeRequestSchema = z.object({
  projectId: idSchema,
  kind: changeRequestKindSchema,
  amount: decimalField("Amount", 12, 2).optional(),
  neededBy: dateField("Needed by").optional(),
  reason: requiredText("Reason", 2000),
});

export const requestDecisionSchema = z.object({
  decision: requestDecisionValueSchema,
  note: requiredText("Decision note", 2000),
});

export type RequestStatus = z.infer<typeof requestStatusSchema>;
export type RequestDecisionInput = z.input<typeof requestDecisionSchema>;
export type CreateChangeRequestInput = z.input<typeof createChangeRequestSchema>;

export interface RequestDecisionDto {
  by: { id: string; name: string };
  note: string;
  at: string;
}

export interface ChangeRequestDto {
  id: string;
  projectId: string;
  projectName: string;
  kind: z.infer<typeof changeRequestKindSchema>;
  amount: string | null;
  neededBy: string | null;
  reason: string;
  raisedBy: { id: string; name: string; role: Role };
  status: RequestStatus;
  decision: RequestDecisionDto | null;
  createdAt: string;
}
