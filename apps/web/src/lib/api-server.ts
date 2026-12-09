import { cookies } from "next/headers";
import { readResponse } from "./api-error";

function apiBaseUrl(): string {
  return (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");
}

/** Call the API from a Server Component or action with the visitor's session. */
async function apiRequest<T>(path: string, method?: "POST" | "PUT", body?: unknown): Promise<T> {
  const cookie = (await cookies()).toString();
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(method ? { "Content-Type": "application/json" } : {}),
    },
    ...(method ? { method, body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });
  return readResponse<T>(response);
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, body: unknown, method: "POST" | "PUT" = "POST"): Promise<T> {
  return apiRequest<T>(path, method, body);
}
