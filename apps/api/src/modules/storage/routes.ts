import { pageInfo, parsePage } from "@/lib/pagination";
import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  PROJECT_STAFF_ROLES,
  ROLES,
  confirmUploadSchema,
  readUrlQuerySchema,
  uploadUrlRequestSchema,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole } from "@/lib/permissions";
import { createReadSasUrl, createUploadSasUrl } from "./blob";
import { countPhotosForUser, listPhotosForUser, toPhotoRecord } from "./queries";
import { assertCanReadPhoto } from "./service";
import { sanitizeFileName } from "./validation";
import { verifyUploadedPhoto } from "./verify";

export const storageRouter = Router();

storageRouter.get("/photos", requireSession, async (_req, res) => {
  assertHasRole(currentUser(res), ROLES);
  const page = parsePage(_req.query);
  const user = currentUser(res);
  const [photos, total] = await Promise.all([listPhotosForUser(user, page), countPhotosForUser(user)]);
  res.json({ photos, page: pageInfo(page, total, photos.length) });
});

/** Issue a short-lived write-only SAS URL for an authenticated user. */
storageRouter.post("/upload-url", requireSession, jsonBody, async (req, res) => {
  assertHasRole(currentUser(res), [...PROJECT_STAFF_ROLES, "field"]);
  const data = uploadUrlRequestSchema.parse(req.body);
  const blobName = `uploads/${currentUser(res).id}/${randomUUID()}-${sanitizeFileName(data.fileName)}`;
  const sas = await createUploadSasUrl(blobName, data.contentType);
  res.json({ uploadUrl: sas.url, blobName, expiresAt: sas.expiresAt });
});

/**
 * Verify the uploaded blob in storage (existence, size <= 10 MB, MIME & magic bytes)
 * and persist metadata in Postgres; delete the blob and reject if validation fails.
 */
storageRouter.post("/confirm", requireSession, jsonBody, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, PROJECT_STAFF_ROLES);
  const data = confirmUploadSchema.parse(req.body);
  const actual = await verifyUploadedPhoto(user, data);
  const photo = {
    blobName: data.blobName,
    fileName: data.fileName,
    contentType: actual.contentType ?? data.contentType,
    sizeBytes: actual.contentLength,
    uploadedById: user.id,
  };
  const record = await prisma.$transaction(async (tx) => {
    const { count } = await tx.uploadedPhoto.createMany({ data: photo, skipDuplicates: true });
    const stored = await tx.uploadedPhoto.findUniqueOrThrow({ where: { blobName: photo.blobName } });
    if (count > 0) {
      await writeAudit(tx, {
        actorId: user.id,
        entityType: "uploaded_photo",
        entityId: stored.id,
        action: "create",
        after: photo,
        ...auditMeta(req),
      });
    }
    return stored;
  });
  res.json({ photo: toPhotoRecord(record) });
});

/** Issue a short-lived read-only SAS URL for an authorized user. */
storageRouter.get("/read-url", requireSession, async (req, res) => {
  assertHasRole(currentUser(res), ROLES);
  const { blobName } = readUrlQuerySchema.parse({ blobName: req.query.blobName ?? "" });
  const photo = await prisma.uploadedPhoto.findUnique({ where: { blobName } });
  if (!photo) {
    throw new ApiError(404, "not_found", "Photo not found.");
  }
  await assertCanReadPhoto(currentUser(res), photo);
  const sas = await createReadSasUrl(photo.blobName);
  res.json({ readUrl: sas.url, expiresAt: sas.expiresAt });
});
