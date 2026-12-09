import { createChangeRequestWorkflowSchema, toDateOnly, type CreateChangeRequestWorkflowInput } from "@nirman/shared";

export const REQUEST_KIND_LABELS: Record<CreateChangeRequestWorkflowInput["kind"], string> = {
  EXTRA_FUNDS: "Budget overrun",
  TIMELINE_EXTENSION: "Timeline delay",
  RESOURCE: "Scope change",
  OTHER: "Other",
};

export function readRequestForm(form: FormData, attachmentBlobKey?: string) {
  const kind = form.get("kind");
  const result = createChangeRequestWorkflowSchema.safeParse({
    projectId: form.get("projectId"),
    kind,
    activityId: form.get("activityId") || undefined,
    attachmentBlobKey,
    amount: kind === "EXTRA_FUNDS" ? form.get("amount") || undefined : undefined,
    neededBy: form.get("neededBy") || undefined,
    reason: form.get("reason"),
  });
  if (!result.success) return result;
  const { neededBy, ...fields } = result.data;
  return { success: true as const, data: { ...fields, ...(neededBy ? { neededBy: toDateOnly(neededBy) } : {}) } };
}
