import { readResponse } from "./api-error";

/** Call the API from the browser. Same origin, so the session cookie is sent automatically. */
export async function apiGet<T>(path: string): Promise<T> {
  return readResponse<T>(await fetch(path));
}

export async function apiPost<T>(
  path: string,
  body: unknown = {},
  method: "POST" | "PUT" | "PATCH" | "DELETE" = "POST"
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readResponse<T>(response);
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiPost<T>(path, body, "PUT");
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return apiPost<T>(path, body, "PATCH");
}

export async function apiDelete<T>(path: string): Promise<T> {
  const response = await fetch(path, { method: "DELETE" });
  return readResponse<T>(response);
}
