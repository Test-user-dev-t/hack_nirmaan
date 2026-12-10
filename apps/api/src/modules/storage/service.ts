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

/**
 * Blob names of photos attached to updates in projects this staff member belongs to.
 *
 * `uploaded_photo` and `evidence` are joined on the blob name rather than by a foreign key, so
 * this cannot be expressed as a relation filter. Pass `only` wherever the caller already knows
 * which names it cares about: without it this reads every evidence row the user can reach, which
 * grows with the whole portfolio.
 */
async function projectPhotoNames(
  user: AuthenticatedUser,
  only?: readonly string[]
): Promise<string[]> {
  if (only && only.length === 0) return [];
  const rows = await prisma.evidence.findMany({
    where: {
      submission: { project: staffProjectFilter(user) },
      ...(only ? { blobKey: { in: [...only] } } : {}),
    },
    select: { blobKey: true },
    distinct: ["blobKey"],
  });
  return rows.map((row) => row.blobKey);
}

/**
 * Which uploaded photos a staff member may see: admin all; everyone else their own uploads, and
 * for partnership also photos attached to updates in projects they are a member of.
 *
 * `names` narrows the evidence lookup to the blob names the caller is actually asking about.
 * Checking one photo always passes it; the photo list cannot, because the filter is what decides
 * the page.
 */
export async function photoVisibility(
  user: AuthenticatedUser,
  names?: readonly string[]
): Promise<Prisma.UploadedPhotoWhereInput> {
  if (user.role === "admin") return {};
  if (user.role !== "partnership") return { uploadedById: user.id };
  return {
    OR: [{ uploadedById: user.id }, { blobName: { in: await projectPhotoNames(user, names) } }],
  };
}

/**
 * Enforce read access for an uploaded photo on the server. Scoped to the one blob being read, so
 * this costs an indexed lookup rather than a scan of every photo the caller could reach.
 */
export async function assertCanReadPhoto(
  user: AuthenticatedUser | null | undefined,
  photo: { blobName: string; uploadedById: string }
): Promise<AuthenticatedUser> {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  const allowed = await prisma.uploadedPhoto.count({
    where: { blobName: photo.blobName, AND: [await photoVisibility(user, [photo.blobName])] },
  });
  if (allowed === 0) {
    throw new AuthorizationError("You do not have permission to view this photo.", 403);
  }
  return user;
}
