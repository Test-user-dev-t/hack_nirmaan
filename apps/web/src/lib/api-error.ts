import type { ApiErrorBody, ApiErrorCode } from "@nirman/shared";

/** An error answer from the API. */
export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly fieldErrors: Record<string, string> = {}
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  const error = (value as Partial<ApiErrorBody> | null)?.error;
  return typeof error?.code === "string" && typeof error.message === "string";
}

/** Return the JSON body of a successful response, or throw an ApiRequestError. */
export async function readResponse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as T;
  if (isErrorBody(body)) {
    const { code, message, fieldErrors } = body.error;
    throw new ApiRequestError(response.status, code, message, fieldErrors);
  }
  throw new ApiRequestError(response.status, "internal_error", "Something went wrong. Please try again.");
}
