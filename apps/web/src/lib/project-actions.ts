import { apiPost } from "./api-client";
import { toFormState, type FormState } from "./form-state";

/* Form submit handlers. The API does all permission checks and validation. */

function fields(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries(formData);
}

const projectPath = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}`;

async function save(path: string, body: unknown, successMessage: string): Promise<FormState> {
  try {
    await apiPost(path, body);
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message: successMessage, fieldErrors: {} };
}

export async function createProjectAction(
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    const rawTargets = formData.get("kpiTargetsJson");
    const templateId = String(formData.get("programTemplateId") ?? "");
    const payload: Record<string, unknown> = {
      ...fields(formData),
      memberIds: formData.getAll("memberIds"),
    };
    if (templateId) {
      payload.programTemplateId = templateId;
      payload.kpiTargets = typeof rawTargets === "string" && rawTargets ? JSON.parse(rawTargets) : [];
    } else if ("programTemplateId" in payload) {
      delete payload.programTemplateId;
    }
    const { id } = await apiPost<{ id: string }>("/api/projects", payload);
    return { ok: true, message: "Project created.", fieldErrors: {}, redirectTo: `/projects/${id}` };
  } catch (error) {
    return toFormState(error);
  }
}

export async function addMilestoneAction(
  projectId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  return save(`${projectPath(projectId)}/milestones`, fields(formData), "Milestone added.");
}

export async function addKpiAction(
  projectId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  return save(`${projectPath(projectId)}/kpis`, fields(formData), "KPI added.");
}

export async function changeTargetAction(
  projectId: string,
  kpiId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const path = `${projectPath(projectId)}/kpis/${encodeURIComponent(kpiId)}/target`;
  return save(path, fields(formData), "New target saved.");
}
