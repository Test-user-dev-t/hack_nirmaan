import { ApiRequestError } from "@/lib/api-error";
import { Alert } from "@/components/ui/alert";

export function AdminFormError({ error }: { error: unknown }) {
  if (!error) return null;

  if (error instanceof ApiRequestError && error.status === 403) {
    return <Alert title="Access denied" variant="error" role="alert">An administrator must have permission to complete this action.</Alert>;
  }
  if (error instanceof ApiRequestError && error.status === 401) {
    return <Alert title="Session ended" variant="error" role="alert">Sign in again to continue.</Alert>;
  }

  const message = error instanceof ApiRequestError ? error.message : "Please try again.";
  return <Alert title="Could not save" variant="error" role="alert">{message}</Alert>;
}
