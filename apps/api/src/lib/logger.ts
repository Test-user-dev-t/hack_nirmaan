import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import pino, { type Logger } from "pino";

/**
 * Structured logging with per-request correlation.
 *
 * Every line is JSON on stdout, which is what a log collector expects — Container Apps, Log
 * Analytics, Datadog and the rest all parse it without configuration. Nothing writes to a file and
 * nothing is formatted for a human in production; `LOG_PRETTY=true` turns on readable output for
 * local development only.
 *
 * The request id is carried in AsyncLocalStorage rather than threaded through every function, so a
 * log line written five calls deep in a service still identifies the request that caused it.
 */

export interface RequestContext {
  requestId: string;
  /** W3C Trace Context trace id, shared with every other service that handled this request. */
  traceId?: string;
  userId?: string;
  role?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

const level = process.env.LOG_LEVEL || (process.env.NODE_ENV === "production" ? "info" : "debug");

export const baseLogger: Logger = pino({
  level,
  // Field names a collector can aggregate on without a mapping layer.
  messageKey: "message",
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: {
    service: "nirman-api",
    env: process.env.NODE_ENV || "development",
  },
  /**
   * Never log credentials or session material, however deeply nested. A log pipeline is a copy of
   * your data in a system with different access rules, so anything secret has to be removed before
   * it leaves the process, not after.
   */
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "headers.cookie",
      "headers.authorization",
      "password",
      "*.password",
      "token",
      "*.token",
      "secret",
      "*.secret",
      "connectionString",
      "DATABASE_URL",
      "BETTER_AUTH_SECRET",
      "VAPID_PRIVATE_KEY",
      "SMTP_URL",
    ],
    censor: "[redacted]",
  },
  ...(process.env.LOG_PRETTY === "true"
    ? { transport: { target: "pino-pretty", options: { colorize: true, translateTime: "HH:MM:ss" } } }
    : {}),
});

/** Run `fn` with a request context attached, so every log line inside it carries the request id. */
export function withRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

/** The current request's context, or undefined outside a request (the worker, startup). */
export function currentContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Add fields to the context of the request already in flight, such as the user once resolved. */
export function enrichContext(fields: Partial<Omit<RequestContext, "requestId">>): void {
  const context = storage.getStore();
  if (context) Object.assign(context, fields);
}

/**
 * A logger bound to the current request. Outside a request it is the base logger, so worker and
 * startup lines are still structured — they simply carry no request id.
 */
export function log(): Logger {
  const context = storage.getStore();
  return context ? baseLogger.child(context) : baseLogger;
}

/** A fresh correlation id. Accepts an inbound one when it looks like an id and not an injection. */
export function newRequestId(inbound?: string | string[]): string {
  const candidate = Array.isArray(inbound) ? inbound[0] : inbound;
  if (candidate && /^[\w-]{8,128}$/.test(candidate)) return candidate;
  return randomUUID();
}

/**
 * W3C Trace Context (`traceparent`) support, by hand rather than through the OpenTelemetry SDK.
 *
 * The SDK monkey-patches HTTP and Prisma at require time. That cannot be verified without running
 * the app, and a failure there stops the process from booting at all — the worst thing to risk on
 * an unverifiable change. Parsing the header costs nothing, cannot fail at startup, and gives the
 * thing that actually matters day to day: one id shared by the proxy, the web app and the API, in
 * every log line.
 *
 * To adopt real spans later, initialise the OTel SDK in `server.ts` before any other import and
 * read the active trace id here instead. Nothing else has to change.
 *
 * Format: version "-" trace-id(32 hex) "-" parent-id(16 hex) "-" flags(2 hex).
 */
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

export function traceIdFrom(header?: string | string[]): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  const match = value ? TRACEPARENT.exec(value.trim()) : null;
  // An all-zero trace id is invalid per the spec and means "no trace".
  if (!match || match[1] === "0".repeat(32)) return undefined;
  return match[1];
}

/** A traceparent to pass on to anything this request calls, continuing the inbound trace. */
export function traceparentFor(traceId: string): string {
  const spanId = randomUUID().replace(/-/g, "").slice(0, 16);
  return `00-${traceId}-${spanId}-01`;
}

/** A new trace id when the caller supplied none. */
export function newTraceId(): string {
  return `${randomUUID()}${randomUUID()}`.replace(/-/g, "").slice(0, 32);
}
