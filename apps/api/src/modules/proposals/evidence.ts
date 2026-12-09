import { randomUUID } from "node:crypto";
import { MAX_PHOTO_SIZE_BYTES } from "@nirman/shared";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { createUploadSasUrl, inspectUploadedBlob } from "@/modules/storage/blob";
import { assertOwnedBlobKey } from "@/modules/storage/service";
import { detectImageMimeType, sanitizeFileName } from "@/modules/storage/validation";
import { evidenceUploadSchema } from "./inputs";

function evidencePrefix(userId: string, proposalId: string): string {
  return `uploads/${userId}/proposal-${proposalId}/`;
}

export async function createEvidenceUpload(user: AuthenticatedUser, proposalId: string, input: unknown) {
  const { fileName, contentType } = evidenceUploadSchema.parse(input);
  const blobName = `${evidencePrefix(user.id, proposalId)}${randomUUID()}-${sanitizeFileName(fileName)}`;
  const sas = await createUploadSasUrl(blobName, contentType);
  return { blobName, uploadUrl: sas.url, expiresAt: sas.expiresAt };
}

export async function checkDecisionEvidence(
  user: AuthenticatedUser, proposalId: string, blobName: string
): Promise<void> {
  assertOwnedBlobKey(user, blobName);
  const proposalPrefix = evidencePrefix(user.id, proposalId);
  const isProposalUpload = blobName.startsWith(proposalPrefix);
  const prefix = isProposalUpload ? proposalPrefix : `uploads/${user.id}/`;
  const name = blobName.slice(prefix.length);
  if (!/^[0-9a-f-]{36}-[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name)) {
    throw new ProjectInputError("Use the exact key returned for the evidence upload.", "evidenceBlobKey");
  }
  const isConfirmedPhoto = !isProposalUpload && await prisma.uploadedPhoto.count({
    where: { blobName, uploadedById: user.id },
  });
  if (!isProposalUpload && !isConfirmedPhoto) {
    throw new ProjectInputError("Upload the evidence for this proposal first.", "evidenceBlobKey");
  }
  const metadata = await inspectUploadedBlob(blobName);
  if (!metadata || metadata.contentLength < 1 || metadata.contentLength > MAX_PHOTO_SIZE_BYTES) {
    throw new ProjectInputError("Upload a file between 1 byte and 10 MB.", "evidenceBlobKey");
  }
  const isPdf = Buffer.from(metadata.headerBytes).subarray(0, 5).toString() === "%PDF-";
  const detected = isPdf && isProposalUpload ? "application/pdf" : detectImageMimeType(metadata.headerBytes);
  if (!detected || metadata.contentType !== detected) {
    throw new ProjectInputError("Evidence must be a PDF, JPEG, PNG or WebP file.", "evidenceBlobKey");
  }
}
