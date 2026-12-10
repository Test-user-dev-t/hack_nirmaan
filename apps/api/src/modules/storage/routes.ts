import { pageInfo, parsePage } from "@/lib/pagination";
import { randomUUID } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  ROLES,
  confirmUploadSchema,
  readUrlQuerySchema,
  uploadUrlRequestSchema,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole } from "@/lib/permissions";
import { createReadSasUrl, createUploadSasUrl } from "./blob";
import { recordUploadEvent, UPLOAD_PREFIX } from "./lifecycle";
import { countPhotosForUser, listPhotosForUser, toPhotoRecord } from "./queries";
import { assertCanReadPhoto, assertOwnedBlobKey } from "./service";
import { sanitizeFileName } from "./validation";
import { confirmUploadedPhoto } from "./verify";

export const storageRouter = Router();
const noQuery = z.strictObject({});

const requireStorageStaff: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), ROLES);
  next();
};

const requireUploader: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), [...ROLES, "field"]);
  next();
};

storageRouter.get("/photos", requireSession, requireStorageStaff, async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [photos, total] = await Promise.all([listPhotosForUser(user, page), countPhotosForUser(user)]);
  res.json({ photos, page: pageInfo(page, total, photos.length) });
});

/** Issue a short-lived create-only SAS URL for an authenticated user. */
storageRouter.post("/upload-url", requireSession, requireUploader, jsonBody, async (req, res) => {
  noQuery.parse(req.query);
  const { id } = currentUser(res);
  const data = uploadUrlRequestSchema.parse(req.body);
  const blobName = `${UPLOAD_PREFIX}${id}/${randomUUID()}-${sanitizeFileName(data.fileName)}`;
  const sas = await createUploadSasUrl(blobName, data.contentType);
  await recordUploadEvent(prisma, blobName, "issue", id, { expiresAt: sas.expiresAt, ...data }, auditMeta(req));
  res.json({ uploadUrl: sas.url, blobName, expiresAt: sas.expiresAt });
});

/**
 * Verify the uploaded blob in storage (existence, size <= 10 MB, MIME & magic bytes)
 * and persist metadata in Postgres; delete the blob and reject if validation fails.
 */
storageRouter.post("/confirm", requireSession, requireStorageStaff, jsonBody, async (req, res) => {
  const user = currentUser(res);
  if (typeof req.body?.blobName === "string") assertOwnedBlobKey(user, req.body.blobName.trim());
  noQuery.parse(req.query);
  const data = confirmUploadSchema.parse(req.body);
  const record = await confirmUploadedPhoto(user, data, auditMeta(req));
  res.json({ photo: toPhotoRecord(record) });
});

/** Issue a short-lived read-only SAS URL for an authorized user. */
storageRouter.get("/read-url", requireSession, requireStorageStaff, async (req, res) => {
  const rawName = req.query.blobName;
  const photo = typeof rawName === "string" && rawName.trim()
    ? await prisma.uploadedPhoto.findUnique({ where: { blobName: rawName.trim() } })
    : null;
  if (photo) await assertCanReadPhoto(currentUser(res), photo);
  const { blobName } = readUrlQuerySchema.parse(req.query);
  if (!photo) {
    throw new ApiError(404, "not_found", "Photo not found.");
  }
  const sas = await createReadSasUrl(blobName);
  res.json({ readUrl: sas.url, expiresAt: sas.expiresAt });
});
