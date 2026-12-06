import { apiPost, apiPut } from "./api-client";
import { toFormState, type FormState } from "./form-state";

/* Form handlers for partners and grants. The API checks roles, membership and limits. */

const fields = (formData: FormData) => Object.fromEntries(formData);

async function run(work: () => Promise<unknown>, message: string): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message, fieldErrors: {} };
}

export async function createPartnerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  try {
    const { id } = await apiPost<{ id: string }>("/api/partners", fields(formData));
    return { ok: true, message: "Partner added.", fieldErrors: {}, redirectTo: `/partners/${id}` };
  } catch (error) {
    return toFormState(error);
  }
}

export async function updatePartnerAction(partnerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  return run(() => apiPut(`/api/partners/${encodeURIComponent(partnerId)}`, fields(formData)), "Partner saved.");
}

export async function createGrantAction(partnerId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  return run(() => apiPost(`/api/partners/${encodeURIComponent(partnerId)}/grants`, fields(formData)), "Grant added.");
}

export async function updateGrantAction(grantId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  return run(() => apiPut(`/api/grants/${encodeURIComponent(grantId)}`, fields(formData)), "Grant saved.");
}

export async function setFundingAction(grantId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const projectId = String(formData.get("projectId") ?? "");
  if (!projectId) return { ok: false, message: null, fieldErrors: { projectId: "Choose a project." } };
  return run(
    () => apiPut(`/api/grants/${encodeURIComponent(grantId)}/funding/${encodeURIComponent(projectId)}`, { amount: formData.get("amount") }),
    "Allocation saved."
  );
}
