import type { ContainerClient } from "@azure/storage-blob";
import { prisma } from "@/lib/db";
import { getBlobProperties, hasStorageStatus, uploadsContainer } from "./blob";
import { findEvidence, findUploadEvent, recordUploadEvent, UPLOAD_ENTITY, UPLOAD_PREFIX, UPLOAD_RETENTION_MS, withUploadLock } from "./lifecycle";

async function expireUpload(container: ContainerClient, blobName: string, cutoff: Date) {
  const blob = container.getBlobClient(blobName);
  const candidate = await withUploadLock(blobName, async (tx) => {
    const [evidence, saved, event] = await Promise.all([
      findEvidence(tx, blobName),
      tx.uploadedPhoto.findUnique({ where: { blobName }, select: { id: true } }),
      findUploadEvent(tx, blobName, ["verify", "expire"]),
    ]);
    if (evidence || saved || event?.action === "verify") return null;

    const properties = await getBlobProperties(blob);
    if (properties && (!properties.lastModified || !properties.etag || properties.lastModified > cutoff)) {
      return null;
    }
    const etag = properties?.etag;
    if (!event) {
      await recordUploadEvent(tx, blobName, "expire", null, etag ? { etag } : {});
    }
    return { etag, expiredWithoutBlob: !event && !properties };
  });
  if (!candidate) return { deleted: false, expiredWithoutBlob: false };
  if (!candidate.etag) return { deleted: false, expiredWithoutBlob: candidate.expiredWithoutBlob };

  // Commit the audit record before deleting. An interrupted delete can be retried by the next
  // scan, and the recorded expiration prevents this key from being attached in the meantime.
  try {
    const { succeeded } = await blob.deleteIfExists({ conditions: { ifMatch: candidate.etag } });
    return { deleted: succeeded, expiredWithoutBlob: false };
  } catch (error) {
    if (hasStorageStatus(error, 412)) return { deleted: false, expiredWithoutBlob: false };
    throw error;
  }
}

async function* abandonedBlobNames(container: ContainerClient, cutoff: Date) {
  try {
    for await (const blob of container.listBlobsFlat({ prefix: UPLOAD_PREFIX })) {
      if (blob.properties.lastModified <= cutoff) yield blob.name;
    }
  } catch (error) {
    // A fresh local setup may not have initialized the upload container yet.
    if (!hasStorageStatus(error, 404)) throw error;
  }
}

async function* unusedUploadNames(cutoff: Date) {
  let cursor = "";
  for (;;) {
    const issues = await prisma.$queryRaw<{ id: string; entityId: string }[]>`
      SELECT issue.id, issue."entityId"
      FROM audit_log AS issue
      WHERE issue."entityType" = ${UPLOAD_ENTITY} AND issue.action = 'issue'
        AND issue."createdAt" <= ${cutoff} AND issue.id > ${cursor}
        AND NOT EXISTS (
          SELECT 1 FROM audit_log AS event
          WHERE event."entityType" = issue."entityType" AND event."entityId" = issue."entityId"
            AND event.action IN ('verify', 'expire')
        )
        AND NOT EXISTS (SELECT 1 FROM uploaded_photo WHERE "blobName" = issue."entityId")
        AND NOT EXISTS (SELECT 1 FROM evidence WHERE "blobKey" = issue."entityId")
      ORDER BY issue.id
      LIMIT 200
    `;
    for (const issue of issues) {
      yield issue.entityId;
      cursor = issue.id;
    }
    if (issues.length < 200) return;
  }
}

export async function cleanAbandonedUploads(now = new Date()) {
  const cutoff = new Date(now.getTime() - UPLOAD_RETENTION_MS);
  const container = uploadsContainer();
  const counts = { checked: 0, deleted: 0, expiredWithoutBlob: 0, failed: 0 };

  for (const names of [abandonedBlobNames(container, cutoff), unusedUploadNames(cutoff)]) {
    for await (const blobName of names) {
      counts.checked++;
      try {
        const result = await expireUpload(container, blobName, cutoff);
        if (result.deleted) counts.deleted++;
        if (result.expiredWithoutBlob) counts.expiredWithoutBlob++;
      } catch (error) {
        counts.failed++;
        console.error("Could not clean up an upload:", error);
      }
    }
  }
  return counts;
}
