import { apiPost } from "./api-client";
import { toFormState, type FormState } from "./form-state";

export async function reviewAction(
  submissionId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    await apiPost(`/api/submissions/${encodeURIComponent(submissionId)}/reviews`, {
      decision: formData.get("decision"),
      comment: formData.get("comment"),
    });
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message: "Decision saved.", fieldErrors: {} };
}

const FIELD_FOR = { submission: "submissionId", milestone: "milestoneId", activity: "activityId" } as const;

export async function commentAction(
  projectId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const [kind, id] = String(formData.get("target") ?? "").split(":");
  const field = FIELD_FOR[kind as keyof typeof FIELD_FOR];
  try {
    await apiPost(`/api/projects/${encodeURIComponent(projectId)}/comments`, {
      body: formData.get("body"),
      isBlocker: formData.get("isBlocker") === "on",
      ...(field ? { [field]: id } : {}),
    });
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message: "Comment added.", fieldErrors: {} };
}
