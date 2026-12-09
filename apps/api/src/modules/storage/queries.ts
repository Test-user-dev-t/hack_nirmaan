import type { UploadedPhoto } from "@prisma/client";
import type { PhotoRecord } from "@nirman/shared";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import type { PageRequest } from "@/lib/pagination";
import { photoVisibility } from "./service";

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
export async function countPhotosForUser(user: AuthenticatedUser): Promise<number> {
  return prisma.uploadedPhoto.count({ where: await photoVisibility(user) });
}

export async function listPhotosForUser(
  user: AuthenticatedUser,
  page?: PageRequest
): Promise<PhotoRecord[]> {
  const rows = await prisma.uploadedPhoto.findMany({
    where: await photoVisibility(user),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: page?.offset ?? 0,
    take: page?.limit ?? 25,
  });

  return rows.map(toPhotoRecord);
}
