import { toNodeHandler } from "better-auth/node";
import express, { type Express } from "express";
import helmet from "helmet";
import { errorHandler, notFoundHandler } from "@/http/errors";
import { normalizeClientIp, requireSession, roleBoundary } from "@/http/middleware";
import { authRateLimit } from "@/http/rate-limit";
import { auth, shouldTrustProxyHeaders } from "@/modules/auth/auth";
import { accountRequestsRouter } from "@/modules/account-requests/routes";
import { calendarRouter } from "@/modules/calendar/routes";
import { requestsRouter } from "@/modules/requests/routes";
import { tasksRouter } from "@/modules/tasks/routes";
import { auditRouter } from "@/modules/audit/routes";
import { activitiesRouter, milestoneActivitiesRouter, sitesRouter } from "@/modules/delivery/routes";
import { catalogRouter } from "@/modules/catalog/routes";
import { programsRouter } from "@/modules/programs/routes";
import { portfolioRagRouter } from "@/modules/status/routes";
import { dashboardRouter } from "@/modules/dashboard/routes";
import { docsRouter } from "@/modules/docs/routes";
import { healthRouter } from "@/modules/health/routes";
import { interactionsRouter } from "@/modules/interactions/routes";
import { escalationsRouter } from "@/modules/escalations/routes";
import { projectsRouter } from "@/modules/projects/routes";
import { storageRouter } from "@/modules/storage/routes";
import { grantsRouter, partnersRouter } from "@/modules/partners/routes";
import { financeRouter, projectMoneyRouter } from "@/modules/money/routes";
import { donorRouter } from "@/modules/donor/routes";
import { fieldRouter } from "@/modules/field/routes";
import { notificationsRouter } from "@/modules/notifications/routes";
import { opsRouter } from "@/modules/ops/routes";
import { oversightRouter } from "@/modules/oversight/routes";
import { teamsRouter } from "@/modules/teams/routes";
import { lineItemImportRouter } from "@/modules/imports/routes";
import { peopleRouter } from "@/modules/people/routes";
import { grantReportCadenceRouter, reportIssueRouter, reportsRouter } from "@/modules/reports/routes";
import { commentsRouter, reviewsRouter } from "@/modules/reviews/routes";
import { submissionsRouter } from "@/modules/submissions/routes";
import { opportunitiesRouter } from "@/modules/opportunities/routes";
import { proposalsRouter } from "@/modules/proposals/routes";

/** Build the HTTP app. CORS is deliberately not enabled: browsers reach it through the web proxy. */
export function createApp(env: Record<string, string | undefined> = process.env): Express {
  const app = express();
  // With TRUST_PROXY, believe the one proxy in front of us for the client address.
  app.set("trust proxy", shouldTrustProxyHeaders(env) ? 1 : false);
  app.disable("x-powered-by");
  app.use(helmet());

  app.use(healthRouter);
  // Public API docs, for a sandbox only: they are mounted only when ENABLE_API_DOCS=true.
  if (env.ENABLE_API_DOCS === "true") app.use(docsRouter());

  // Better Auth reads the raw request, so it is mounted before any body parser.
  app.all("/api/auth/{*path}", authRateLimit(env), normalizeClientIp, toNodeHandler(auth));

  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // One guard for every route below: donors never write, outside roles stay on their own surface.
  app.use("/api", roleBoundary);
  app.get("/api/me", requireSession, (_req, res) => {
    res.json({ user: res.locals.user, sessionId: res.locals.sessionId });
  });
  app.use("/api/field", fieldRouter);
  app.use("/api/donor", donorRouter);
  app.use("/api/reports", reportIssueRouter);
  app.use("/api/expense-checks", financeRouter);
  app.use("/api/ops", opsRouter);
  app.use("/api/oversight", oversightRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/people", peopleRouter);
  app.use("/api/teams", teamsRouter);
  app.use("/api/tasks", tasksRouter);
  app.use("/api/requests", requestsRouter);
  app.use("/api/account-requests", accountRequestsRouter);
  app.use("/api/calendar", calendarRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api/catalog", catalogRouter);
  app.use("/api/programs", programsRouter);
  app.use("/api/storage", storageRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api/portfolio", portfolioRagRouter);
  app.use("/api/partners", partnersRouter);
  app.use("/api/grants/:grantId/report-cadence", grantReportCadenceRouter);
  app.use("/api/grants", grantsRouter);
  app.use("/api/projects/:id/sites", sitesRouter);
  app.use("/api/projects/:id/activities", activitiesRouter);
  app.use("/api/projects/:id/milestones", milestoneActivitiesRouter);
  app.use("/api/projects/:id/submissions", submissionsRouter);
  app.use("/api/projects/:id/comments", commentsRouter);
  app.use("/api/projects/:id/reports", reportsRouter);
  app.use("/api/projects/:id", projectMoneyRouter);
  app.use("/api", interactionsRouter);
  app.use("/api", escalationsRouter);
  app.use("/api/projects/:id/import/line-items", lineItemImportRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api", opportunitiesRouter);
  app.use("/api", proposalsRouter);
  app.use("/api", reviewsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
