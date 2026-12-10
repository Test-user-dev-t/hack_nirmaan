import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import { z } from "zod";
import type { ApiErrorBody, ApiErrorCode } from "@nirman/shared";
import { log } from "@/lib/logger";
import { AuthorizationError } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

/** An expected failure with a status code and a message that is safe to show. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function sendError(res: Response, error: ApiError): void {
  const requestId = typeof res.locals.requestId === "string" ? res.locals.requestId : undefined;
  const body: ApiErrorBody = {
    error: { code: error.code, message: error.message, fieldErrors: error.fieldErrors, requestId },
  };
  res.status(error.status).json(body);
}

function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    fieldErrors[String(issue.path[0] ?? "")] ??= issue.message;
    // Entries inside lists also get their full path, for example "values.2.value".
    fieldErrors[issue.path.join(".")] ??= issue.message;
  }
  return fieldErrors;
}

/** Errors raised by Express body parsing carry a `type` string. */
function bodyParserType(error: unknown): string | null {
  return typeof error === "object" && error !== null && "type" in error
    ? String(error.type)
    : null;
}

export function toApiError(error: unknown): ApiError | null {
  if (error instanceof ApiError) return error;
  if (error instanceof AuthorizationError) {
    const code = error.statusCode === 401 ? "unauthenticated" : "forbidden";
    return new ApiError(error.statusCode, code, error.message);
  }
  if (error instanceof z.ZodError) {
    const message = error.issues[0]?.message ?? "Invalid request.";
    return new ApiError(400, "validation_failed", message, zodFieldErrors(error));
  }
  if (error instanceof ProjectInputError) {
    const fieldErrors = error.field ? { [error.field]: error.message } : undefined;
    return new ApiError(400, "invalid_input", error.message, fieldErrors);
  }
  const type = bodyParserType(error);
  if (type === "entity.parse.failed") {
    return new ApiError(400, "bad_request", "Invalid JSON request body.");
  }
  if (type === "entity.too.large") {
    return new ApiError(413, "payload_too_large", "The request is too large.");
  }
  return null;
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, new ApiError(404, "not_found", "Not found."));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = toApiError(error);
  if (known) {
    sendError(res, known);
    return;
  }
  // The only place an unexpected error is recorded. The message sent to the caller stays generic;
  // the stack goes to the log, correlated by request id so the two can be matched up.
  log().error({ err: error }, "unhandled API error");
  sendError(res, new ApiError(500, "internal_error", "Something went wrong. Please try again."));
};
