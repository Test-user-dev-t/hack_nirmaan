import { Router } from "express";
import { prisma } from "@/lib/db";

export const healthRouter = Router();

let shuttingDown = false;

/** Called by the server on SIGTERM so readiness fails before connections are closed. */
export function setShuttingDown(value: boolean): void {
  shuttingDown = value;
}

/**
 * Liveness: is this process still running and able to answer? It deliberately does not touch
 * Postgres. A liveness probe that checks the database restarts every replica during a brief
 * database blip, which turns a short outage into a restart storm.
 */
healthRouter.get(["/api/health/live", "/health/live"], (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({ status: "ok" });
});

/**
 * Readiness: should this replica receive traffic? Fails while Postgres is unreachable and while
 * the process is draining, so the load balancer takes it out without the orchestrator killing it.
 */
healthRouter.get(["/api/health/ready", "/health/ready"], async (_req, res) => {
  res.set("Cache-Control", "no-store");
  if (shuttingDown) {
    res.status(503).json({ status: "draining", database: "unknown" });
    return;
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", database: "ok" });
  } catch {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});

/**
 * The original combined probe, kept so existing deployments and monitors keep working. Point
 * liveness at /health/live and readiness at /health/ready instead.
 */
healthRouter.get(["/api/health", "/health"], async (_req, res) => {
  res.set("Cache-Control", "no-store");
  if (shuttingDown) {
    res.status(503).json({ status: "draining", database: "unknown" });
    return;
  }
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", database: "ok" });
  } catch {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});
