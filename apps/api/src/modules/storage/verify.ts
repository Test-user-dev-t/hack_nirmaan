import type { ConfirmUploadInput } from "@nirman/shared";
import type { Prisma, UploadedPhoto } from "@prisma/client";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import type { AuthenticatedUser } from "@/lib/permissions";
import { deleteBlob, hasStorageStatus, inspectUploadedBlob, type InspectedBlob } from "./blob";
import { findEvidence, findUploadEvent, recordUploadEvent, withUploadLock } from "./lifecycle";
import { assertOwnedBlobKey } from "./service";
import { validateStoredBlobMetadata } from "./validation";

function changedPhoto(): ApiError {
  return new ApiError(409, "conflict", "This photo changed after it was checked. Upload it again.");
}

async function verify<T>(
  user: AuthenticatedUser,
  data: ConfirmUploadInput,
  usePhoto: (tx: Prisma.TransactionClient, actual: InspectedBlob, saved: UploadedPhoto | null) => Promise<T>
): Promise<T> {
  const { blobName } = data;
  assertOwnedBlobKey(user, blobName);

  const result = await withUploadLock(blobName, async (tx) => {
    if (await findEvidence(tx, blobName)) {
      throw new ApiError(400, "invalid_input", "This photo is already part of a submission.");
    }
    if (await findUploadEvent(tx, blobName, ["expire", "reject"])) {
      throw new ApiError(400, "invalid_input", "This upload is no longer available. Upload it again.");
    }

    const saved = await tx.uploadedPhoto.findUnique({ where: { blobName } });
    const verified = await findUploadEvent(tx, blobName, ["verify"]);
    const revision = verified?.afterJson;
    const pinned = revision && typeof revision === "object" && "etag" in revision ? revision.etag : undefined;
    const actual = await inspectUploadedBlob(blobName).catch((error: unknown) => {
      if (hasStorageStatus(error, 412)) throw changedPhoto();
      if (hasStorageStatus(error, 404)) return null;
      throw error;
    });
    if (!actual) {
      if (verified || saved) throw changedPhoto();
      throw new ApiError(400, "invalid_input", "Uploaded file was not found in storage.");
    }
    if (verified ? pinned !== actual.etag : saved && (
      actual.lastModified > saved.createdAt ||
      actual.contentLength !== saved.sizeBytes ||
      actual.contentType !== saved.contentType
    )) {
      throw changedPhoto();
    }

    const validation = validateStoredBlobMetadata(actual, data);
    if (!validation.ok) {
      if (verified || saved) throw new ApiError(400, "invalid_input", validation.reason);
      await recordUploadEvent(tx, blobName, "reject", user.id, { etag: actual.etag, reason: validation.reason });
      return { ok: false, reason: validation.reason, etag: actual.etag } as const;
    }

    // Submission services check Blob before their business transaction. Pin the revision here so
    // cleanup cannot delete it in between verification and creation of the evidence row.
    if (!verified) await recordUploadEvent(tx, blobName, "verify", user.id, { etag: actual.etag });
    return { ok: true, value: await usePhoto(tx, actual, saved) } as const;
  });

  if (!result.ok) {
    try {
      await deleteBlob(blobName, result.etag);
    } catch (error) {
      if (!hasStorageStatus(error, 412)) throw error;
    }
    throw new ApiError(400, "invalid_input", result.reason);
  }
  return result.value;
}

export function verifyUploadedPhoto(user: AuthenticatedUser, data: ConfirmUploadInput): Promise<InspectedBlob> {
  return verify(user, data, async (_tx, actual) => actual);
}

export function confirmUploadedPhoto(user: AuthenticatedUser, data: ConfirmUploadInput, meta: AuditRequestMeta) {
  return verify(user, data, async (tx, actual, saved) => {
    if (saved) return saved;

    const photo = await tx.uploadedPhoto.create({
      data: {
        blobName: data.blobName,
        fileName: data.fileName,
        contentType: actual.contentType ?? data.contentType,
        sizeBytes: actual.contentLength,
        uploadedById: user.id,
      },
    });
    await recordUploadEvent(tx, data.blobName, "confirm", user.id, { photoId: photo.id, etag: actual.etag }, meta);
    return photo;
  });
}
