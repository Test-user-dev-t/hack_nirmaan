import type { ConfirmUploadInput } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { deleteBlob, inspectUploadedBlob } from "./blob";
import { assertOwnedBlobKey } from "./service";
import { validateStoredBlobMetadata, type StoredBlobMetadata } from "./validation";

/**
 * Check a browser upload before it is recorded: the caller's own blob, not already used as
 * evidence, and really a JPEG, PNG or WebP of the stated size. Invalid files are deleted.
 */
export async function verifyUploadedPhoto(
  user: AuthenticatedUser,
  data: ConfirmUploadInput
): Promise<StoredBlobMetadata> {
  assertOwnedBlobKey(user, data.blobName);

  // Checked first: a failed validation deletes the blob, and submitted evidence must survive.
  const used = await prisma.evidence.findUnique({
    where: { blobKey: data.blobName },
    select: { id: true },
  });
  if (used) {
    throw new ApiError(400, "invalid_input", "This photo is already part of a submission.");
  }

  const actual = await inspectUploadedBlob(data.blobName);
  if (!actual) {
    throw new ApiError(400, "invalid_input", "Uploaded file was not found in storage.");
  }
  const validation = validateStoredBlobMetadata(actual, data);
  if (!validation.ok) {
    await deleteBlob(data.blobName);
    throw new ApiError(400, "invalid_input", validation.reason);
  }
  return actual;
}
