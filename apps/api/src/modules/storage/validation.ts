import { z } from "zod";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type ImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;

export const uploadUrlRequestSchema = z.object({
  fileName: z.string().trim().min(1, "File name is required.").max(160),
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    message: "Only JPEG, PNG, and WebP photos are supported.",
  }),
  sizeBytes: z
    .number()
    .int()
    .positive("File cannot be empty.")
    .max(MAX_PHOTO_SIZE_BYTES, "Photo must be 10 MB or smaller."),
});

export const confirmUploadSchema = uploadUrlRequestSchema.extend({
  blobName: z.string().trim().min(1, "Blob name is required.").max(300),
});

export const readUrlQuerySchema = z.object({
  blobName: z.string().trim().min(1, "Blob name is required.").max(300),
});

export type UploadUrlRequest = z.infer<typeof uploadUrlRequestSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;

export interface StoredBlobMetadata {
  contentLength: number;
  contentType: string | undefined;
  headerBytes: Uint8Array;
}

/** Sanitize an uploaded filename so it is safe to embed in a blob key. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "photo";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  return cleaned.length > 0 ? cleaned.slice(0, 100) : "photo";
}

/** Identify JPEG, PNG, or WebP from file magic bytes, returning null otherwise. */
export function detectImageMimeType(bytes: Uint8Array): ImageMimeType | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Verify that the stored blob's actual size, Content-Type, and magic bytes
 * match the validated upload request and stay within allowed limits.
 */
export function validateStoredBlobMetadata(
  actual: StoredBlobMetadata,
  expected: Pick<ConfirmUploadInput, "contentType" | "sizeBytes">
): { ok: true } | { ok: false; reason: string } {
  if (
    actual.contentLength <= 0 ||
    actual.contentLength > MAX_PHOTO_SIZE_BYTES
  ) {
    return { ok: false, reason: "Stored photo exceeds the 10 MB size limit." };
  }

  if (actual.contentLength !== expected.sizeBytes) {
    return {
      ok: false,
      reason: "Stored photo size does not match the requested upload size.",
    };
  }

  if (
    !actual.contentType ||
    !ALLOWED_IMAGE_MIME_TYPES.includes(actual.contentType as ImageMimeType) ||
    actual.contentType !== expected.contentType
  ) {
    return {
      ok: false,
      reason: "Stored photo content type does not match an allowed image type.",
    };
  }

  const detectedMime = detectImageMimeType(actual.headerBytes);
  if (detectedMime !== expected.contentType) {
    return {
      ok: false,
      reason: "Uploaded file contents do not match a valid JPEG, PNG, or WebP image.",
    };
  }

  return { ok: true };
}
