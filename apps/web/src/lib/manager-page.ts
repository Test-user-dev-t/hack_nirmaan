import { notFound, redirect } from "next/navigation";
import { MANAGER_ROLES, hasRole } from "@nirman/shared";
import { ApiRequestError } from "./api-error";
import { apiGet } from "./api-server";
import { requireServerSession } from "./session";

/** Partner and grant pages are for admin and partnership staff. */
export async function requireManagerSession() {
  const session = await requireServerSession();
  if (!hasRole(session.user, MANAGER_ROLES)) redirect("/dashboard");
  return session;
}

export async function getOr404<T>(path: string): Promise<T> {
  try {
    return await apiGet<T>(path);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) notFound();
    throw error;
  }
}
