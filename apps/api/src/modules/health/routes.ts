import { Router } from "express";
import { prisma } from "@/lib/db";

export const healthRouter = Router();

/** Liveness and database readiness probe returning 200 when Postgres is reachable. */
healthRouter.get(["/api/health", "/health"], async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", database: "ok" });
  } catch {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
});
