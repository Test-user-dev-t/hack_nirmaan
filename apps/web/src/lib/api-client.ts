import { readResponse } from "./api-error";

/** Call the API from the browser. Same origin, so the session cookie is sent automatically. */
export async function apiGet<T>(path: string): Promise<T> {
  return readResponse<T>(await fetch(path));
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readResponse<T>(response);
}
