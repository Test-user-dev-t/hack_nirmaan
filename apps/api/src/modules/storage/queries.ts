import type { UploadedPhoto } from "@prisma/client";
import type { PhotoRecord } from "@nirman/shared";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";

export function toPhotoRecord(row: UploadedPhoto): PhotoRecord {
  return {
    id: row.id,
    blobName: row.blobName,
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    uploadedById: row.uploadedById,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Return uploaded photos visible to the signed-in user from Postgres. */
export async function listPhotosForUser(
  user: AuthenticatedUser
): Promise<PhotoRecord[]> {
  const where =
    user.role === "admin" || user.role === "partnership"
      ? {}
      : { uploadedById: user.id };

  const rows = await prisma.uploadedPhoto.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return rows.map(toPhotoRecord);
}
