import { notFound, redirect } from "next/navigation";
import { PARTNERSHIP_VIEW_ROLES, hasRole } from "@nirman/shared";
import { ApiRequestError } from "./api-error";
import { apiGet } from "./api-server";
import { requireServerSession } from "./session";

/** Partner and grant pages are for admin and partnership staff. */
export async function requirePartnershipViewSession() {
  const session = await requireServerSession();
  if (!hasRole(session.user, PARTNERSHIP_VIEW_ROLES)) redirect("/forbidden");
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
