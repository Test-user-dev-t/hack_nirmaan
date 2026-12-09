import { randomUUID } from "node:crypto";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_PHOTO_SIZE_BYTES, uploadUrlRequestSchema } from "@nirman/shared";
import { z } from "zod";
import type { AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { createUploadSasUrl, inspectUploadedBlob } from "@/modules/storage/blob";
import { assertOwnedBlobKey } from "@/modules/storage/service";
import { detectImageMimeType, sanitizeFileName } from "@/modules/storage/validation";

const uploadSchema = uploadUrlRequestSchema.extend({
  contentType: z.enum([...ALLOWED_IMAGE_MIME_TYPES, "application/pdf"]),
}).strict();

export async function createAttachmentUpload(user: AuthenticatedUser, projectId: string, input: unknown) {
  const { fileName, contentType } = uploadSchema.parse(input);
  const blobName = `uploads/${user.id}/change-requests/${projectId}/${randomUUID()}-${sanitizeFileName(fileName)}`;
  const sas = await createUploadSasUrl(blobName, contentType);
  return { uploadUrl: sas.url, blobName, expiresAt: sas.expiresAt };
}

export async function verifyAttachment(
  user: AuthenticatedUser,
  projectId: string,
  key: string,
  field: "attachmentBlobKey" | "evidenceBlobKey",
): Promise<void> {
  assertOwnedBlobKey(user, key);
  const requestPrefix = `uploads/${user.id}/change-requests/`;
  if (key.startsWith(requestPrefix) && !key.startsWith(`${requestPrefix}${projectId}/`)) {
    throw new ProjectInputError("Choose an attachment uploaded for this project.", field);
  }
  const blob = await inspectUploadedBlob(key);
  if (!blob || blob.contentLength <= 0 || blob.contentLength > MAX_PHOTO_SIZE_BYTES) {
    throw new ProjectInputError("Upload an attachment of up to 10 MB.", field);
  }
  const isPdf = Buffer.from(blob.headerBytes.subarray(0, 5)).toString("ascii") === "%PDF-";
  const detectedType = isPdf ? "application/pdf" : detectImageMimeType(blob.headerBytes);
  if (!detectedType || detectedType !== blob.contentType) {
    throw new ProjectInputError("Upload a valid PDF, JPEG, PNG or WebP attachment.", field);
  }
}
