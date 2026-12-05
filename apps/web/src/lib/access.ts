import { notFound, redirect } from "next/navigation";
import { ApiRequestError } from "./api-error";

/** Turn API access errors into the 403 page or the 404 page. Other errors are re-thrown. */
export function handleAccessError(error: unknown): never {
  if (error instanceof ApiRequestError) {
    if (error.status === 403) redirect("/forbidden");
    if (error.status === 404) notFound();
  }
  throw error;
}
