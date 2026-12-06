import { cache } from "react";
import { redirect } from "next/navigation";
import type { MeResponse } from "@nirman/shared";
import { ApiRequestError } from "./api-error";
import { apiGet } from "./api-server";

/** Ask the API who is signed in. Returns null when nobody is. */
export const getServerSession = cache(async function getServerSession(): Promise<MeResponse | null> {
  try {
    return await apiGet<MeResponse>("/api/me");
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
});

/** Require an authenticated session in a Server Component, redirecting to /login otherwise. */
export async function requireServerSession(): Promise<MeResponse> {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}
