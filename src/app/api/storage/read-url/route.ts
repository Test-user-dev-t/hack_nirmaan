import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { AuthorizationError } from "@/lib/permissions";
import { getServerSession } from "@/modules/auth/session";
import { createReadSasUrl } from "@/modules/storage/blob";
import { assertCanReadPhoto } from "@/modules/storage/service";
import { readUrlQuerySchema } from "@/modules/storage/validation";

/** Issue a short-lived read-only SAS URL for an authorized user. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = readUrlQuerySchema.safeParse({
    blobName: searchParams.get("blobName") ?? "",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Missing blobName parameter." },
      { status: 400 }
    );
  }

  const photo = await prisma.uploadedPhoto.findUnique({
    where: { blobName: parsed.data.blobName },
  });

  if (!photo) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }

  try {
    assertCanReadPhoto(session.user, photo.uploadedById);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    throw error;
  }

  const sas = await createReadSasUrl(photo.blobName);
  return NextResponse.json({
    readUrl: sas.url,
    expiresAt: sas.expiresAt,
  });
}
