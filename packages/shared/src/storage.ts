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

export interface PhotoRecord {
  id: string;
  blobName: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedById: string;
  createdAt: string;
}
