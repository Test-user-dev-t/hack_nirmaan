import type { Prisma } from "@prisma/client";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";

export const UPLOAD_ENTITY = "storage_upload";
export const UPLOAD_PREFIX = "uploads/";
export const UPLOAD_RETENTION_MS = 24 * 60 * 60 * 1000;

type UploadAction = "issue" | "verify" | "confirm" | "reject" | "expire";

export async function recordUploadEvent(
  db: Prisma.TransactionClient,
  blobName: string,
  action: UploadAction,
  actorId: string | null,
  afterJson: Prisma.InputJsonObject,
  meta: AuditRequestMeta = {}
) {
  return db.auditLog.create({
    data: { entityType: UPLOAD_ENTITY, entityId: blobName, action, actorId, afterJson, ...meta },
  });
}

export function findUploadEvent(tx: Prisma.TransactionClient, blobName: string, actions: UploadAction[]) {
  return tx.auditLog.findFirst({
    where: { entityType: UPLOAD_ENTITY, entityId: blobName, action: { in: actions } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { action: true, afterJson: true },
  });
}

/** Serialize verification and expiration for a key across API and worker processes. */
export function withUploadLock<T>(blobName: string, run: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`storage:${blobName}`}, 0))`;
    return run(tx);
  }, { timeout: 15_000 });
}

export function findEvidence(tx: Prisma.TransactionClient, blobName: string) {
  return tx.evidence.findUnique({ where: { blobKey: blobName }, select: { id: true } });
}
