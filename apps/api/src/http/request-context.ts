import type { RequestHandler } from "express";
import {
  enrichContext,
  log,
  newRequestId,
  newTraceId,
  traceIdFrom,
  traceparentFor,
  withRequestContext,
} from "@/lib/logger";
import type { AuthenticatedUser } from "@/lib/permissions";

/** Paths that would otherwise fill the log with one line per probe, every few seconds. */
const QUIET = /^\/(api\/)?health(\/|$)/;

/**
 * First middleware on every request. Assigns a correlation id, puts it on the response so a
 * support request can quote it, and logs one line per completed request.
 *
 * The id is taken from an inbound `x-request-id` when there is one — so a trace started at the
 * proxy or the web app keeps the same id through the API — and generated otherwise.
 *
 * One line per request, written on finish rather than on arrival, so it carries the status and
 * duration. Logging on arrival as well would double the volume for no extra information.
 */
export const requestContext: RequestHandler = (req, res, next) => {
  const requestId = newRequestId(req.headers["x-request-id"]);
  // Continue the caller's trace when there is one, so the API's log lines join up with the web
  // app's and the proxy's rather than starting a new story.
  const traceId = traceIdFrom(req.headers.traceparent) ?? newTraceId();
  res.setHeader("x-request-id", requestId);
  res.setHeader("traceparent", traceparentFor(traceId));
  res.locals.requestId = requestId;
  res.locals.traceId = traceId;

  withRequestContext({ requestId, traceId }, () => {
    const startedAt = process.hrtime.bigint();

    res.on("finish", () => {
      if (QUIET.test(req.path) && res.statusCode < 400) return;
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const user = res.locals.user as AuthenticatedUser | undefined;
      // Attach the caller only once the session has been resolved further down the chain.
      if (user) enrichContext({ userId: user.id, role: user.role });
      const line = {
        method: req.method,
        // req.route is unavailable here, so the raw path is used; query strings are dropped
        // because they can carry search text the user typed.
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
      };
      if (res.statusCode >= 500) log().error(line, "request failed");
      else if (res.statusCode >= 400) log().warn(line, "request rejected");
      else log().info(line, "request");
    });

    next();
  });
};
