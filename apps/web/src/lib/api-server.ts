import { cookies } from "next/headers";
import { readResponse } from "./api-error";

function apiBaseUrl(): string {
  return (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");
}

/** Call the API from a Server Component, as the visitor: their cookie is passed along. */
export async function apiGet<T>(path: string): Promise<T> {
  const cookie = (await cookies()).toString();
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    headers: cookie ? { cookie } : {},
    cache: "no-store",
  });
  return readResponse<T>(response);
}
