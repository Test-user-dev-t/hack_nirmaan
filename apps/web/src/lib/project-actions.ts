"use server";

import { apiPost } from "./api-server";
import { toFormState, type FormState } from "./form-state";

/* Form submit handlers. The API does all permission checks and validation. */

function fields(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries([...formData].filter(([name]) => !name.startsWith("$ACTION_")));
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
    const { id } = await apiPost<{ id: string }>("/api/projects", {
      ...fields(formData),
      memberIds: formData.getAll("memberIds"),
    });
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

export async function addActivityAction(
  projectId: string,
  milestoneId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  return save(`${projectPath(projectId)}/milestones/${encodeURIComponent(milestoneId)}/activities`, {
    ...fields(formData),
    startDate: formData.get("startDate") || undefined,
    budgetAmount: formData.get("budgetAmount") || undefined,
  }, "Activity added to the plan.");
}

export async function updateActivityAction(
  projectId: string,
  activityId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    await apiPost(`${projectPath(projectId)}/activities/${encodeURIComponent(activityId)}`, fields(formData), "PUT");
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message: "Activity plan updated.", fieldErrors: {} };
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
