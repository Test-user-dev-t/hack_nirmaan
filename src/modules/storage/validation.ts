import { z } from "zod";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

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

/** Sanitize an uploaded filename so it is safe to embed in a blob key. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "photo";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  return cleaned.length > 0 ? cleaned.slice(0, 100) : "photo";
}
