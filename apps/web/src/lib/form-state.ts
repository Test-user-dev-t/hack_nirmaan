import { ApiRequestError } from "./api-error";

export interface FormState {
  ok: boolean;
  message: string | null;
  fieldErrors: Record<string, string>;
  /** Page to open after a successful save. */
  redirectTo?: string;
}

export const EMPTY_FORM_STATE: FormState = { ok: false, message: null, fieldErrors: {} };

/** Turn an API error the user can act on into messages for the form. Others are re-thrown. */
export function toFormState(error: unknown): FormState {
  if (error instanceof ApiRequestError && error.code !== "internal_error") {
    const message =
      error.code === "validation_failed" ? "Please fix the highlighted fields." : error.message;
    return { ok: false, message, fieldErrors: error.fieldErrors };
  }
  throw error;
}
