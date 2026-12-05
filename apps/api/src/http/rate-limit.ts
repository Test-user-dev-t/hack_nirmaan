import rateLimit from "express-rate-limit";
import { ApiError, sendError } from "./errors";

const WINDOW_MS = 60 * 1000;
const DEFAULT_MAX = 20;

/**
 * Limits failed sign-in and other auth writes per client address. Successful requests are not
 * counted. Counters live in memory, so each API replica keeps its own.
 */
export function authRateLimit(env: Record<string, string | undefined> = process.env) {
  const configured = Number(env.AUTH_RATE_LIMIT_MAX);
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_MAX,
    skip: (req) => req.method !== "POST",
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // The web proxy always adds X-Forwarded-For; whether to believe it is set by TRUST_PROXY.
    validate: { xForwardedForHeader: false },
    handler: (_req, res) => {
      sendError(
        res,
        new ApiError(429, "rate_limited", "Too many attempts. Wait a minute and try again.")
      );
    },
  });
}
