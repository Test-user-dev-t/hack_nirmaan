import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { AuthorizationError, staffProjectFilter } from "@/lib/permissions";

/** Check whether a user owns the target blob key namespace. */
export function isOwnedBlobKey(userId: string, blobName: string): boolean {
  return blobName.startsWith(`uploads/${userId}/`);
}

/** Enforce that a user can only confirm uploads inside their own blob prefix. */
export function assertOwnedBlobKey(
  user: AuthenticatedUser | null | undefined,
  blobName: string
): AuthenticatedUser {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  if (!isOwnedBlobKey(user.id, blobName)) {
    throw new AuthorizationError(
      "You cannot register a file uploaded by another user.",
      403
    );
  }
  return user;
}

/** Blob names of photos attached to updates in projects this staff member belongs to. */
async function projectPhotoNames(user: AuthenticatedUser): Promise<string[]> {
  const rows = await prisma.evidence.findMany({
    where: { submission: { project: staffProjectFilter(user) } },
    select: { blobKey: true },
  });
  return rows.map((row) => row.blobKey);
}

/**
 * Which uploaded photos a staff member may see: admin all; everyone else their own uploads, and
 * for partnership also photos attached to updates in projects they are a member of.
 */
export async function photoVisibility(user: AuthenticatedUser): Promise<Prisma.UploadedPhotoWhereInput> {
  if (user.role === "admin") return {};
  if (user.role !== "partnership") return { uploadedById: user.id };
  return { OR: [{ uploadedById: user.id }, { blobName: { in: await projectPhotoNames(user) } }] };
}

/** Enforce read access for an uploaded photo on the server. */
export async function assertCanReadPhoto(
  user: AuthenticatedUser | null | undefined,
  photo: { blobName: string; uploadedById: string }
): Promise<AuthenticatedUser> {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  const allowed = await prisma.uploadedPhoto.count({
    where: { blobName: photo.blobName, AND: [await photoVisibility(user)] },
  });
  if (allowed === 0) {
    throw new AuthorizationError("You do not have permission to view this photo.", 403);
  }
  return user;
}
