import { z } from "zod";
import type { DonorDecisionDto } from "./donor-decisions";
import { pageQuerySchema } from "./pagination";
import { idSchema, requiredText } from "./projects";
import { createChangeRequestSchema, type ChangeRequestDto } from "./requests";
import { blobKeySchema } from "./workflow-fields";

export const CHANGE_REQUEST_STATUSES = [
  "PENDING", "FORWARDED_TO_DONOR", "APPROVED", "REJECTED", "WITHDRAWN",
] as const;
export const changeRequestStatusSchema = z.enum(CHANGE_REQUEST_STATUSES);
export type ChangeRequestStatus = z.infer<typeof changeRequestStatusSchema>;

export const changeRequestParamsSchema = z.strictObject({ id: idSchema });
export const changeRequestWorkflowQuerySchema = pageQuerySchema.extend({
  status: changeRequestStatusSchema.optional(),
  projectId: idSchema.optional(),
  activityId: idSchema.optional(),
}).strict();

export const createChangeRequestWorkflowSchema = createChangeRequestSchema.extend({
  activityId: idSchema.optional(),
  attachmentBlobKey: blobKeySchema.optional(),
}).strict().superRefine((data, ctx) => {
  if (data.kind === "EXTRA_FUNDS" && (!data.amount || !/[1-9]/.test(data.amount))) {
    ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount above zero." });
  }
  if (data.kind === "TIMELINE_EXTENSION" && !data.neededBy) {
    ctx.addIssue({ code: "custom", path: ["neededBy"], message: "Choose the proposed due date." });
  }
});

export const forwardChangeRequestSchema = z.strictObject({});
export const withdrawChangeRequestSchema = z.strictObject({ reason: requiredText("Reason", 2000) });
export type CreateChangeRequestWorkflowInput = z.input<typeof createChangeRequestWorkflowSchema>;

export interface ChangeRequestWorkflowDto extends Omit<ChangeRequestDto, "status" | "decision"> {
  status: ChangeRequestStatus;
  activityId: string | null;
  attachmentBlobKey: string | null;
  forwardedAt: string | null;
  forwardedById: string | null;
  donorDecisions: DonorDecisionDto[];
  legacyDecision: ChangeRequestDto["decision"];
}
