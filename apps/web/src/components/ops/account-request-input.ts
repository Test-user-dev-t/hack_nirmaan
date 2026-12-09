import { requiredText } from "@nirman/shared";
import { z } from "zod";

export const accountRequestInput = z.object({
  projectId: z.string().trim().min(1, "Choose a project.").max(64),
  siteId: z.string().trim().min(1, "Choose a site.").max(64),
  fullName: requiredText("Full name", 120),
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  phone: z.string().trim().transform((value) => value || undefined),
  reason: z.string().trim().min(1, "Explain why this person needs an account."),
});

export const emptyAccountRequest = { projectId: "", siteId: "", fullName: "", email: "", phone: "", reason: "" };

export type AccountRequestDraft = typeof emptyAccountRequest;
