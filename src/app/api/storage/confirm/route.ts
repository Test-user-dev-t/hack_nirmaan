import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { AuthorizationError } from "@/lib/permissions";
import { getServerSession } from "@/modules/auth/session";
import { deleteBlob, inspectUploadedBlob } from "@/modules/storage/blob";
import { assertOwnedBlobKey } from "@/modules/storage/service";
import {
  confirmUploadSchema,
  validateStoredBlobMetadata,
} from "@/modules/storage/validation";

/**
 * Verify the uploaded blob in storage (existence, size <= 10 MB, MIME & magic bytes)
 * and persist metadata in Postgres; delete the blob and reject if validation fails.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = confirmUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid upload payload." },
      { status: 400 }
    );
  }

  try {
    assertOwnedBlobKey(session.user, parsed.data.blobName);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    throw error;
  }

  const actual = await inspectUploadedBlob(parsed.data.blobName);
  if (!actual) {
    return NextResponse.json(
      { error: "Uploaded file was not found in storage." },
      { status: 400 }
    );
  }

  const validation = validateStoredBlobMetadata(actual, parsed.data);
  if (!validation.ok) {
    await deleteBlob(parsed.data.blobName);
    return NextResponse.json({ error: validation.reason }, { status: 400 });
  }

  const record = await prisma.uploadedPhoto.upsert({
    where: { blobName: parsed.data.blobName },
    update: {},
    create: {
      blobName: parsed.data.blobName,
      fileName: parsed.data.fileName,
      contentType: actual.contentType ?? parsed.data.contentType,
      sizeBytes: actual.contentLength,
      uploadedById: session.user.id,
    },
  });

  return NextResponse.json({
    photo: {
      id: record.id,
      blobName: record.blobName,
      fileName: record.fileName,
      contentType: record.contentType,
      sizeBytes: record.sizeBytes,
      uploadedById: record.uploadedById,
      createdAt: record.createdAt.toISOString(),
    },
  });
}
