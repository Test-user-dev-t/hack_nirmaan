import { z } from "zod";
import { idSchema, optionalText, requiredText } from "./projects";
import { requestStatusSchema, type RequestDecisionDto, type RequestStatus } from "./requests";

export const accountRequestQuerySchema = z.object({
  status: requestStatusSchema.or(z.literal("")).optional(),
});

export const createAccountRequestSchema = z.object({
  projectId: idSchema,
  siteId: idSchema,
  fullName: requiredText("Full name", 120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  phone: optionalText(40),
  reason: requiredText("Reason", 2000),
});

export type CreateAccountRequestInput = z.input<typeof createAccountRequestSchema>;

export interface AccountRequestDto {
  id: string;
  projectId: string;
  projectName: string;
  siteId: string;
  siteName: string;
  fullName: string;
  email: string;
  phone: string | null;
  reason: string;
  requestedBy: { id: string; name: string };
  status: RequestStatus;
  decision: RequestDecisionDto | null;
  createdUserId: string | null;
  createdAt: string;
}

export type AccountRequestDecisionDto = AccountRequestDto & { temporaryPassword?: string };
