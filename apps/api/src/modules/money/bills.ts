import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { ALLOWED_IMAGE_MIME_TYPES, EXPENSE_ROLES, MAX_PHOTO_SIZE_BYTES, ROLES, idSchema } from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { createReadSasUrl, createUploadSasUrl, hasStorageStatus, inspectUploadedBlob } from "@/modules/storage/blob";
import { findUploadEvent, recordUploadEvent, withUploadLock } from "@/modules/storage/lifecycle";
import { detectImageMimeType, type StoredBlobMetadata } from "@/modules/storage/validation";

const billRequest = z.object({
  contentType: z.enum(["application/pdf", ...ALLOWED_IMAGE_MIME_TYPES]),
  sizeBytes: z.number().int().positive().max(MAX_PHOTO_SIZE_BYTES, "Choose a file up to 10 MB."),
});
export const expenseBillSchema = z.object({ billBlobName: z.string().min(1).max(256).optional() });
const billPrefix = (actorId: string, projectId: string) => `uploads/expense-bills/${actorId}/${projectId}/`;
type BillRequest = z.infer<typeof billRequest>;

function unavailableBill(): ApiError {
  return new ApiError(400, "invalid_input", "Upload the receipt or bill again.");
}

export function matchesBill(actual: StoredBlobMetadata, expected: BillRequest): boolean {
  if (actual.contentLength !== expected.sizeBytes || actual.contentType !== expected.contentType) return false;
  if (expected.contentType === "application/pdf") {
    return Buffer.from(actual.headerBytes.subarray(0, 5)).equals(Buffer.from("%PDF-"));
  }
  return detectImageMimeType(actual.headerBytes) === expected.contentType;
}

export async function issueBillUpload(user: AuthenticatedUser | null | undefined, projectId: string, input: unknown) {
  const actor = await assertProjectAccess(user, projectId, EXPENSE_ROLES);
  const id = idSchema.parse(projectId);
  const data = billRequest.parse(input);
  const blobName = billPrefix(actor.id, id) + randomUUID();
  const { url, expiresAt } = await createUploadSasUrl(blobName, data.contentType);
  await recordUploadEvent(prisma, blobName, "issue", actor.id, data);
  return { blobName, uploadUrl: url, expiresAt };
}

/** The expense and verification commit together under the same lock used by upload cleanup. */
export function attachBill<T>(
  actor: AuthenticatedUser,
  projectId: string,
  billBlobName: string | undefined,
  save: (tx: Prisma.TransactionClient, blobName?: string) => Promise<T>
): Promise<T> {
  if (!billBlobName) return prisma.$transaction((tx) => save(tx));
  if (!billBlobName.startsWith(billPrefix(actor.id, projectId))) throw unavailableBill();

  return withUploadLock(billBlobName, async (tx) => {
    const issue = await findUploadEvent(tx, billBlobName, ["issue", "verify", "expire"]);
    if (issue?.action !== "issue") throw unavailableBill();
    const expected = billRequest.safeParse(issue.afterJson);
    if (!expected.success) throw unavailableBill();
    const actual = await inspectUploadedBlob(billBlobName).catch((error: unknown) => {
      if (hasStorageStatus(error, 404) || hasStorageStatus(error, 412)) throw unavailableBill();
      throw error;
    });
    if (!actual || !matchesBill(actual, expected.data)) {
      throw new ApiError(400, "invalid_input", "The uploaded bill did not match its file type or size. Choose a PDF, JPEG, PNG or WebP.");
    }
    const result = await save(tx, billBlobName);
    await recordUploadEvent(tx, billBlobName, "verify", actor.id, { etag: actual.etag });
    return result;
  });
}

export async function readExpenseBill(user: AuthenticatedUser | null | undefined, projectId: string, expenseId: string) {
  await assertProjectAccess(user, projectId, ROLES);
  const row = await prisma.expenseEntry.findFirst({
    where: { id: idSchema.parse(expenseId), projectId: idSchema.parse(projectId) },
    select: { documentBlobKey: true },
  });
  if (!row?.documentBlobKey) throw new ApiError(404, "not_found", "There is no bill for this expense.");
  return createReadSasUrl(row.documentBlobKey);
}
