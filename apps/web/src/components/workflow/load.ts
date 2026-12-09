import { ZodError } from "zod";
import { ApiRequestError } from "@/lib/api-error";

export type WorkflowResult<T> =
  | { state: "ready"; data: T }
  | { state: "empty" | "forbidden" | "error" };

export async function loadWorkflow<T>(request: Promise<T>): Promise<WorkflowResult<T>> {
  try {
    return { state: "ready", data: await request };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 404) return { state: "empty" };
      if (error.status === 401 || error.status === 403) return { state: "forbidden" };
    }
    return { state: "error" };
  }
}

export function actionError(error: unknown): string {
  if (error instanceof ZodError) return error.issues.map((issue) => issue.message).join(" ");
  if (error instanceof ApiRequestError) {
    if (error.status === 401 || error.status === 403) return "You do not have permission for this action.";
    if (error.status === 404) return "This action is currently unavailable.";
    return [error.message, ...Object.values(error.fieldErrors)].join(" ");
  }
  return error instanceof Error ? error.message : "Could not save. Please try again.";
}
