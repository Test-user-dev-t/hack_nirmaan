"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerSession } from "@/modules/auth/session";
import { toFormState, type FormState } from "./form-state";
import { addKpi, addMilestone, changeKpiTarget, createProject } from "./service";

/*
 * Server actions are public endpoints. Each one reads the session here and hands the user to
 * the service, which checks role and project membership before validating the raw input.
 */

function fields(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries(formData);
}

async function currentUser() {
  const session = await getServerSession();
  return session?.user ?? null;
}

async function saveToProject(
  projectId: string,
  successMessage: string,
  work: () => Promise<unknown>
): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    return toFormState(error);
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  return { ok: true, message: successMessage, fieldErrors: {} };
}

export async function createProjectAction(
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await currentUser();
  let projectId: string;
  try {
    const project = await createProject(user, {
      ...fields(formData),
      memberIds: formData.getAll("memberIds"),
    });
    projectId = project.id;
  } catch (error) {
    return toFormState(error);
  }
  revalidatePath("/projects");
  redirect(`/projects/${projectId}`);
}

export async function addMilestoneAction(
  projectId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await currentUser();
  return saveToProject(projectId, "Milestone added.", () =>
    addMilestone(user, projectId, fields(formData))
  );
}

export async function addKpiAction(
  projectId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await currentUser();
  return saveToProject(projectId, "KPI added.", () =>
    addKpi(user, projectId, fields(formData))
  );
}

export async function changeTargetAction(
  projectId: string,
  kpiId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await currentUser();
  return saveToProject(projectId, "New target saved.", () =>
    changeKpiTarget(user, projectId, kpiId, fields(formData))
  );
}
