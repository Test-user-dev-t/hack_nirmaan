import { z } from "zod";
import type { DonorDecisionDto } from "./donor-decisions";
import { pageQuerySchema } from "./pagination";
import { dateField, decimalField, idSchema, requiredText } from "./projects";
import { readUrlQuerySchema } from "./storage";

export const CHANGE_REQUEST_TYPES = ["BUDGET_OVERRUN", "TIMELINE_DELAY", "SCOPE_CHANGE", "OTHER"] as const;
export const CHANGE_REQUEST_STATUSES = ["PENDING", "FORWARDED_TO_DONOR", "APPROVED", "REJECTED", "WITHDRAWN"] as const;
export const changeRequestTypeSchema = z.enum(CHANGE_REQUEST_TYPES);
export const changeRequestStatusSchema = z.enum(CHANGE_REQUEST_STATUSES);
export type ChangeRequestType = z.infer<typeof changeRequestTypeSchema>;
export type ChangeRequestStatus = z.infer<typeof changeRequestStatusSchema>;

const transitions: Record<ChangeRequestStatus, readonly ChangeRequestStatus[]> = {
  PENDING: ["FORWARDED_TO_DONOR", "WITHDRAWN"],
  FORWARDED_TO_DONOR: ["APPROVED", "REJECTED", "WITHDRAWN"],
  APPROVED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function canTransitionChangeRequest(from: ChangeRequestStatus, to: ChangeRequestStatus): boolean {
  return transitions[from].includes(to);
}

export const createChangeRequestSchema = z.strictObject({
  type: changeRequestTypeSchema,
  reason: requiredText("Reason", 4000),
  activityId: idSchema.nullish(),
  milestoneId: idSchema.nullish(),
  amount: decimalField("Amount", 12, 2).refine((amount) => Number(amount) > 0, "Use an amount greater than zero.").nullish(),
  newDate: dateField("New date").nullish(),
  attachmentBlobKey: readUrlQuerySchema.shape.blobName.nullish(),
}).refine(({ type, amount }) => type !== "BUDGET_OVERRUN" || amount != null, {
  path: ["amount"],
  message: "Enter the additional budget needed.",
}).refine(({ type, newDate }) => type !== "TIMELINE_DELAY" || newDate != null, {
  path: ["newDate"],
  message: "Enter a new date for the delayed work.",
});

export const withdrawChangeRequestSchema = z.strictObject({
  reason: requiredText("Reason for withdrawing", 4000),
});
export const changeRequestListQuerySchema = pageQuerySchema.omit({ q: true }).extend({
  status: changeRequestStatusSchema.optional(),
  type: changeRequestTypeSchema.optional(),
}).strict();

export type CreateChangeRequestInput = z.input<typeof createChangeRequestSchema>;
export type WithdrawChangeRequestInput = z.input<typeof withdrawChangeRequestSchema>;

export interface ChangeRequestDto {
  id: string;
  projectId: string;
  activityId: string | null;
  milestoneId: string | null;
  type: ChangeRequestType;
  reason: string;
  amount: string | null;
  newDate: string | null;
  status: ChangeRequestStatus;
  raisedById: string;
  forwardedAt: string | null;
  forwardedById: string | null;
  attachmentBlobKey: string | null;
  createdAt: string;
}

export interface ChangeRequestDetailDto extends ChangeRequestDto {
  donorDecision: DonorDecisionDto | null;
  history: {
    action: string;
    actorId: string | null;
    fromStatus: ChangeRequestStatus | null;
    toStatus: ChangeRequestStatus;
    note: string | null;
    createdAt: string;
  }[];
}
