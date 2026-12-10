import { notFound, redirect } from "next/navigation";
import { ApiRequestError } from "./api-error";
import { apiGet } from "./api-server";
import { requireServerSession } from "./session";
import { canManageInUi } from "./ui-permissions";

/** Partner and grant pages are for partnership staff (Admin uses Escalations, People, and Audit). */
export async function requireManagerSession() {
  const session = await requireServerSession();
  if (!canManageInUi(session.user)) redirect("/forbidden");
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
