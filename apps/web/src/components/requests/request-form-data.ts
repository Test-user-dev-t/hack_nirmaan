import { idSchema } from "@nirman/shared";
import { z } from "zod";
import { REQUEST_KINDS, type RequestKind } from "@/lib/api-types/requests";

export const REQUEST_KIND_LABELS: Record<RequestKind, string> = {
  EXTRA_FUNDS: "Extra funds",
  TIMELINE_EXTENSION: "Timeline extension",
  RESOURCE: "Resources",
  OTHER: "Other",
};

const requestFormSchema = z.object({
  projectId: idSchema,
  kind: z.enum(REQUEST_KINDS),
  amount: z.string().trim()
    .regex(/^\d+(\.\d+)?$/, "Enter an amount without commas.")
    .refine((value) => /[1-9]/.test(value), "Enter an amount greater than zero.")
    .optional(),
  neededBy: z.iso.date("Enter a valid date.").optional(),
  reason: z.string().trim().min(1, "Enter a reason for the request."),
}).refine((input) => input.kind !== "EXTRA_FUNDS" || input.amount !== undefined, {
  path: ["amount"],
  message: "Enter the amount you need.",
});

export function readRequestForm(form: FormData) {
  const kind = form.get("kind");
  return requestFormSchema.safeParse({
    projectId: form.get("projectId"),
    kind,
    amount: kind === "EXTRA_FUNDS" ? form.get("amount") || undefined : undefined,
    neededBy: form.get("neededBy") || undefined,
    reason: form.get("reason"),
  });
}
