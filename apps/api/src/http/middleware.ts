import express, { type Request, type RequestHandler, type Response } from "express";
import { assertProjectAccess, routeRefusal, type AuthenticatedUser } from "@/lib/permissions";
import { ROLES } from "@nirman/shared";
import { enrichContext } from "@/lib/logger";
import { resolveSession } from "@/modules/auth/session";
import { ApiError } from "./errors";

/** Look up the signed-in user once per request and keep it on res.locals. */
async function loadCaller(req: Request, res: Response): Promise<void> {
  if (res.locals.callerLoaded) return;
  const { session, setCookies } = await resolveSession(req.headers);
  if (setCookies.length > 0) res.append("Set-Cookie", setCookies);
  res.locals.callerLoaded = true;
  if (session) {
    res.locals.user = session.user;
    res.locals.sessionId = session.sessionId;
    enrichContext({ userId: session.user.id, role: session.user.role });
  }
}

/** Step 1 on every protected route: reject requests without a valid session. */
export const requireSession: RequestHandler = async (req, res, next) => {
  await loadCaller(req, res);
  if (!res.locals.user) {
    throw new ApiError(401, "unauthenticated", "Authentication required.");
  }
  next();
};

/**
 * Before routing: field coordinators and donors reach only their own surface, and a donor can never
 * send a write. Anonymous requests pass through to the routes, which answer 401 themselves.
 */
export const roleBoundary: RequestHandler = async (req, res, next) => {
  await loadCaller(req, res);
  const user = res.locals.user as AuthenticatedUser | undefined;
  const refusal = user ? routeRefusal(user.role, req.method, req.originalUrl.split("?")[0] ?? "") : null;
  if (refusal) throw new ApiError(403, "forbidden", refusal);
  next();
};

export function currentUser(res: Response): AuthenticatedUser {
  return res.locals.user as AuthenticatedUser;
}

/** Step 2 on project routes: the user must belong to the project (admins always do). */
export const requireProjectAccess: RequestHandler = async (req, res, next) => {
  await assertProjectAccess(currentUser(res), String(req.params.id), ROLES);
  next();
};

/**
 * Replace any caller-supplied X-Forwarded-For with the address Express trusts (see TRUST_PROXY),
 * so Better Auth cannot be fed a made-up client address.
 */
export const normalizeClientIp: RequestHandler = (req, _res, next) => {
  if (req.ip) req.headers["x-forwarded-for"] = req.ip;
  next();
};

const parseJson = express.json({ limit: "100kb" });

/**
 * Parse the body only after the caller has been checked. Requiring a JSON content type also
 * stops other websites from posting plain HTML forms with a signed-in user's cookie.
 */
export const jsonBody: RequestHandler = (req, res, next) => {
  if (!req.is("application/json")) {
    next(new ApiError(415, "unsupported_media_type", "Send the request body as JSON."));
    return;
  }
  parseJson(req, res, next);
};

/** Sign-in and the other auth writes are small; nothing legitimate comes close to this. */
const AUTH_BODY_LIMIT_BYTES = 16 * 1024;

/**
 * Cap the request body on the Better Auth routes.
 *
 * Better Auth reads the raw request, so it is mounted ahead of `express.json({ limit: "100kb" })`
 * and that limit never applies to it. Without this, a sign-in body is unbounded, and every attempt
 * costs a password hash.
 *
 * This reads the declared length and nothing else. It deliberately does NOT attach a `data`
 * listener to count a chunked body: doing so switches the request into flowing mode, and any
 * asynchronous middleware added between here and `toNodeHandler` would then let chunks arrive
 * before Better Auth attaches its own listener, silently truncating the body. A body with no
 * declared length is refused with 411 instead, which is what that status exists for. Every HTTP
 * client that posts a JSON string — browsers, fetch, curl, supertest — sets Content-Length, so
 * this is not reachable in normal use.
 */
export const limitAuthBody: RequestHandler = (req, _res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  const header = req.headers["content-length"];
  if (header === undefined) {
    // No body at all is fine; a streamed body we cannot measure is not.
    if (req.headers["transfer-encoding"] === undefined) {
      next();
      return;
    }
    next(
      new ApiError(411, "length_required", "Send this request with a Content-Length header.")
    );
    return;
  }
  const declared = Number(header);
  if (!Number.isFinite(declared) || declared < 0) {
    next(new ApiError(400, "bad_request", "Invalid Content-Length header."));
    return;
  }
  if (declared > AUTH_BODY_LIMIT_BYTES) {
    next(new ApiError(413, "payload_too_large", "The request is too large."));
    return;
  }
  next();
};
