import type { Server } from "node:http";
import { createApp } from "@/app";
import { baseLogger } from "@/lib/logger";
import { prisma } from "@/lib/db";
import { setShuttingDown } from "@/modules/health/routes";

const port = Number(process.env.API_PORT || process.env.PORT || 4000);

/**
 * How long in-flight requests get to finish before the process exits anyway. Keep this below the
 * orchestrator's own grace period (Azure Container Apps allows 30s by default) so the API always
 * chooses its own exit rather than being killed mid-request.
 */
const SHUTDOWN_GRACE_MS = Number(process.env.SHUTDOWN_GRACE_MS || 15_000);

const server: Server = createApp().listen(port, () => {
  baseLogger.info({ port }, "API listening");
});

// Without this, a client holding a keep-alive socket open can delay close() indefinitely.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 70_000;

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  // A second signal means the operator is impatient: go now.
  if (shuttingDown) {
    baseLogger.warn({ signal }, "second signal received, exiting immediately");
    process.exit(1);
  }
  shuttingDown = true;
  // Fail readiness first, so the load balancer stops sending new requests before we close.
  setShuttingDown(true);
  baseLogger.info({ signal, graceMs: SHUTDOWN_GRACE_MS }, "draining");

  // close() only resolves once every connection is done, which may never happen.
  const forceExit = setTimeout(() => {
    baseLogger.error({ graceMs: SHUTDOWN_GRACE_MS }, "shutdown timed out with requests in flight");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);
  forceExit.unref();

  await new Promise<void>((resolve) => server.close(() => resolve()));
  server.closeIdleConnections?.();
  await prisma.$disconnect().catch((error: unknown) => {
    baseLogger.error({ err: error }, "error disconnecting from the database");
  });
  clearTimeout(forceExit);
  baseLogger.info("shutdown complete");
  process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => void shutdown(signal));
}

// A rejected promise nobody handled leaves the process in an unknown state. Log it and let the
// orchestrator restart us, rather than serving traffic from a process we cannot reason about.
process.on("unhandledRejection", (reason) => {
  baseLogger.fatal({ err: reason }, "unhandled promise rejection");
  void shutdown("unhandledRejection");
});
process.on("uncaughtException", (error) => {
  baseLogger.fatal({ err: error }, "uncaught exception");
  void shutdown("uncaughtException");
});
