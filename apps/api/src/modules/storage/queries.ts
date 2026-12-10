import type { Prisma, UploadedPhoto } from "@prisma/client";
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

/**
 * The photo filter for one request. Build it once and pass it to both functions below: for a
 * partnership user it reads every evidence row they can reach, so computing it per call meant
 * the list page ran that scan twice in parallel.
 */
export async function photoFilterFor(user: AuthenticatedUser): Promise<Prisma.UploadedPhotoWhereInput> {
  return photoVisibility(user);
}

/** Return uploaded photos visible to the signed-in user from Postgres. */
export async function countPhotosForUser(
  user: AuthenticatedUser,
  where?: Prisma.UploadedPhotoWhereInput
): Promise<number> {
  return prisma.uploadedPhoto.count({ where: where ?? (await photoVisibility(user)) });
}

export async function listPhotosForUser(
  user: AuthenticatedUser,
  page?: PageRequest,
  where?: Prisma.UploadedPhotoWhereInput
): Promise<PhotoRecord[]> {
  const rows = await prisma.uploadedPhoto.findMany({
    where: where ?? (await photoVisibility(user)),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: page?.offset ?? 0,
    take: page?.limit ?? 25,
  });

  return rows.map(toPhotoRecord);
}
