import { apiPost } from "./api-client";
import { toFormState, type FormState } from "./form-state";

const base = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/money`;
const fields = (formData: FormData) => Object.fromEntries(formData);

async function run(work: () => Promise<unknown>, message: string): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    return toFormState(error);
  }
  return { ok: true, message, fieldErrors: {} };
}

export async function receiptAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  return run(() => apiPost(`${base(projectId)}/receipts`, fields(formData)), "Receipt recorded.");
}

export async function correctReceiptAction(
  projectId: string,
  receiptId: string,
  _previous: FormState,
  formData: FormData
): Promise<FormState> {
  const body = formData.get("cancel") === "on" ? { cancel: true } : { ...fields(formData), cancel: false };
  return run(() => apiPost(`${base(projectId)}/receipts/${encodeURIComponent(receiptId)}/correct`, body), "Correction recorded.");
}

export async function expenseAction(projectId: string, _previous: FormState, formData: FormData): Promise<FormState> {
  return run(() => apiPost(`${base(projectId)}/expenses`, fields(formData)), "Expense recorded.");
}
