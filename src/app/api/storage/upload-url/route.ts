import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/modules/auth/session";
import { createUploadSasUrl } from "@/modules/storage/blob";
import {
  sanitizeFileName,
  uploadUrlRequestSchema,
} from "@/modules/storage/validation";

/** Issue a short-lived write-only SAS URL for an authenticated user. */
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

  const parsed = uploadUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid upload request." },
      { status: 400 }
    );
  }

  const safeName = sanitizeFileName(parsed.data.fileName);
  const blobName = `uploads/${session.user.id}/${randomUUID()}-${safeName}`;
  const sas = await createUploadSasUrl(blobName, parsed.data.contentType);

  return NextResponse.json({
    uploadUrl: sas.url,
    blobName,
    expiresAt: sas.expiresAt,
  });
}
