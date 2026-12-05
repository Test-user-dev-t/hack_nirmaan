import type { AuthenticatedUser } from "@/lib/permissions";
import { AuthorizationError } from "@/lib/permissions";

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
 * Determine whether an authenticated user may request a read SAS URL for a photo.
 * Admin and partnership roles can review uploaded photos; ops can view their own uploads.
 */
export function canReadPhoto(
  user: AuthenticatedUser | null | undefined,
  uploadedById: string
): boolean {
  if (!user) {
    return false;
  }
  if (user.role === "admin" || user.role === "partnership") {
    return true;
  }
  return user.id === uploadedById;
}

/** Enforce read access for an uploaded photo on the server. */
export function assertCanReadPhoto(
  user: AuthenticatedUser | null | undefined,
  uploadedById: string
): AuthenticatedUser {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  if (!canReadPhoto(user, uploadedById)) {
    throw new AuthorizationError(
      "You do not have permission to view this photo.",
      403
    );
  }
  return user;
}
