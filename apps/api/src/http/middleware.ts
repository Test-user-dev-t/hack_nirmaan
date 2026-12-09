import express, { type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { assertProjectAccess, routeRefusal, type AuthenticatedUser } from "@/lib/permissions";
import { ROLES } from "@nirman/shared";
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

/** Read an optional empty JSON body on an action that takes no input. */
export const optionalJsonBody: RequestHandler = (req, res, next) => {
  if (!req.headers["transfer-encoding"] && Number(req.headers["content-length"] ?? 0) === 0) {
    next();
    return;
  }
  jsonBody(req, res, next);
};

export const emptyInput = z.strictObject({});
