import { toNodeHandler } from "better-auth/node";
import express, { type Express } from "express";
import helmet from "helmet";
import { errorHandler, notFoundHandler } from "@/http/errors";
import { normalizeClientIp, requireSession } from "@/http/middleware";
import { authRateLimit } from "@/http/rate-limit";
import { auth, shouldTrustProxyHeaders } from "@/modules/auth/auth";
import { dashboardRouter } from "@/modules/dashboard/routes";
import { healthRouter } from "@/modules/health/routes";
import { projectsRouter } from "@/modules/projects/routes";
import { storageRouter } from "@/modules/storage/routes";
import { grantsRouter, partnersRouter } from "@/modules/partners/routes";
import { moneyRouter } from "@/modules/money/routes";
import { reportsRouter } from "@/modules/reports/routes";
import { commentsRouter, reviewsRouter } from "@/modules/reviews/routes";
import { submissionsRouter } from "@/modules/submissions/routes";
import { notificationsRouter } from "@/modules/notifications/routes";
import { opportunitiesRouter } from "@/modules/opportunities/routes";
import { interactionsRouter, myAcknowledgementsRouter } from "@/modules/interactions/routes";
import { escalationsRouter, projectEscalationsRouter } from "@/modules/escalations/routes";
import { changeRequestsRouter } from "@/modules/requests/routes";

/** Build the HTTP app. CORS is deliberately not enabled: browsers reach it through the web proxy. */
export function createApp(env: Record<string, string | undefined> = process.env): Express {
  const app = express();
  // With TRUST_PROXY, believe the one proxy in front of us for the client address.
  app.set("trust proxy", shouldTrustProxyHeaders(env) ? 1 : false);
  app.disable("x-powered-by");
  app.use(helmet());

  app.use(healthRouter);

  // Better Auth reads the raw request, so it is mounted before any body parser.
  app.all("/api/auth/{*path}", authRateLimit(env), normalizeClientIp, toNodeHandler(auth));

  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/me", requireSession, (_req, res) => {
    res.json({ user: res.locals.user, sessionId: res.locals.sessionId });
  });
  app.use("/api/storage", storageRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/opportunities", opportunitiesRouter);
  app.use("/api/me", myAcknowledgementsRouter);
  app.use("/api/escalations", escalationsRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/partners", partnersRouter);
  app.use("/api/grants", grantsRouter);
  app.use("/api/projects/:id/submissions", submissionsRouter);
  app.use("/api/projects/:id/interactions", interactionsRouter);
  app.use("/api/projects/:id/escalations", projectEscalationsRouter);
  app.use("/api/projects/:id/changes", changeRequestsRouter);
  app.use("/api/projects/:id/comments", commentsRouter);
  app.use("/api/projects/:id/reports", reportsRouter);
  app.use("/api/projects/:id/money", moneyRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api", reviewsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
