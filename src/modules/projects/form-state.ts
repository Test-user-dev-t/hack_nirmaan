import { z } from "zod";
import { AuthorizationError } from "@/lib/permissions";
import { ProjectInputError } from "./errors";

export interface FormState {
  ok: boolean;
  message: string | null;
  fieldErrors: Record<string, string>;
}

export const EMPTY_FORM_STATE: FormState = { ok: false, message: null, fieldErrors: {} };

/** Turn a known failure into messages for the form. Unknown errors are re-thrown. */
export function toFormState(error: unknown): FormState {
  if (error instanceof z.ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const field = String(issue.path[0] ?? "");
      fieldErrors[field] ??= issue.message;
    }
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }
  if (error instanceof ProjectInputError) {
    return {
      ok: false,
      message: error.message,
      fieldErrors: error.field ? { [error.field]: error.message } : {},
    };
  }
  if (error instanceof AuthorizationError) {
    return { ok: false, message: error.message, fieldErrors: {} };
  }
  throw error;
}
