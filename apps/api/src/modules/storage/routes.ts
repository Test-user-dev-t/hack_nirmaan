import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  confirmUploadSchema,
  readUrlQuerySchema,
  uploadUrlRequestSchema,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { prisma } from "@/lib/db";
import { createReadSasUrl, createUploadSasUrl, deleteBlob, inspectUploadedBlob } from "./blob";
import { listPhotosForUser, toPhotoRecord } from "./queries";
import { assertCanReadPhoto, assertOwnedBlobKey } from "./service";
import { sanitizeFileName, validateStoredBlobMetadata } from "./validation";

export const storageRouter = Router();

storageRouter.get("/photos", requireSession, async (_req, res) => {
  res.json({ photos: await listPhotosForUser(currentUser(res)) });
});

/** Issue a short-lived write-only SAS URL for an authenticated user. */
storageRouter.post("/upload-url", requireSession, jsonBody, async (req, res) => {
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
  const data = confirmUploadSchema.parse(req.body);
  assertOwnedBlobKey(user, data.blobName);

  const actual = await inspectUploadedBlob(data.blobName);
  if (!actual) {
    throw new ApiError(400, "invalid_input", "Uploaded file was not found in storage.");
  }

  const validation = validateStoredBlobMetadata(actual, data);
  if (!validation.ok) {
    await deleteBlob(data.blobName);
    throw new ApiError(400, "invalid_input", validation.reason);
  }

  const record = await prisma.uploadedPhoto.upsert({
    where: { blobName: data.blobName },
    update: {},
    create: {
      blobName: data.blobName,
      fileName: data.fileName,
      contentType: actual.contentType ?? data.contentType,
      sizeBytes: actual.contentLength,
      uploadedById: user.id,
    },
  });
  res.json({ photo: toPhotoRecord(record) });
});

/** Issue a short-lived read-only SAS URL for an authorized user. */
storageRouter.get("/read-url", requireSession, async (req, res) => {
  const { blobName } = readUrlQuerySchema.parse({ blobName: req.query.blobName ?? "" });
  const photo = await prisma.uploadedPhoto.findUnique({ where: { blobName } });
  if (!photo) {
    throw new ApiError(404, "not_found", "Photo not found.");
  }
  assertCanReadPhoto(currentUser(res), photo.uploadedById);
  const sas = await createReadSasUrl(photo.blobName);
  res.json({ readUrl: sas.url, expiresAt: sas.expiresAt });
});
