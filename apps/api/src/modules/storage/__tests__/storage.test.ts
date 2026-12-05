import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import {
  assertCanReadPhoto,
  assertOwnedBlobKey,
} from "@/modules/storage/service";
import {
  MAX_PHOTO_SIZE_BYTES,
  sanitizeFileName,
  uploadUrlRequestSchema,
  validateStoredBlobMetadata,
} from "@/modules/storage/validation";

const mockGetServerSession = vi.fn();
const mockInspectUploadedBlob = vi.fn();
const mockDeleteBlob = vi.fn();
const mockUpsertPhoto = vi.fn();

vi.mock("@/modules/auth/session", () => ({
  getServerSession: () => mockGetServerSession(),
}));

vi.mock("@/modules/storage/blob", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/storage/blob")>();
  return {
    ...actual,
    inspectUploadedBlob: (...args: unknown[]) =>
      mockInspectUploadedBlob(...args),
    deleteBlob: (...args: unknown[]) => mockDeleteBlob(...args),
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    uploadedPhoto: {
      upsert: (...args: unknown[]) => mockUpsertPhoto(...args),
    },
  },
}));

const opsUserA: AuthenticatedUser = {
  id: "user-ops-a",
  email: "ops-a@nirman.org",
  name: "Ops A",
  role: "ops",
};

const opsUserB: AuthenticatedUser = {
  id: "user-ops-b",
  email: "ops-b@nirman.org",
  name: "Ops B",
  role: "ops",
};

const partnershipUser: AuthenticatedUser = {
  id: "user-part",
  email: "partnership@nirman.org",
  name: "Partnership",
  role: "partnership",
};

const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const HTML_BYTES = new TextEncoder().encode("<html>oops</html>");

describe("storage validation and permissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates upload metadata with Zod and sanitizes filenames", () => {
    expect(
      uploadUrlRequestSchema.safeParse({
        fileName: "school-visit.jpg",
        contentType: "image/jpeg",
        sizeBytes: 1024,
      }).success
    ).toBe(true);

    expect(
      uploadUrlRequestSchema.safeParse({
        fileName: "malware.exe",
        contentType: "application/octet-stream",
        sizeBytes: 1024,
      }).success
    ).toBe(false);

    expect(
      uploadUrlRequestSchema.safeParse({
        fileName: "huge.png",
        contentType: "image/png",
        sizeBytes: MAX_PHOTO_SIZE_BYTES + 1,
      }).success
    ).toBe(false);

    expect(sanitizeFileName("../../secret photo (1).png")).toBe(
      "secret_photo__1_.png"
    );
  });

  it("rejects cross-user blob confirmation and unauthorized photo reads", () => {
    expect(() =>
      assertOwnedBlobKey(opsUserA, "uploads/user-ops-b/file.png")
    ).toThrowError(AuthorizationError);

    expect(() =>
      assertOwnedBlobKey(opsUserA, "uploads/user-ops-a/file.png")
    ).not.toThrow();

    expect(() => assertCanReadPhoto(null, opsUserA.id)).toThrowError(
      AuthorizationError
    );

    expect(() => assertCanReadPhoto(opsUserB, opsUserA.id)).toThrowError(
      AuthorizationError
    );

    expect(() => assertCanReadPhoto(opsUserA, opsUserA.id)).not.toThrow();
    expect(() =>
      assertCanReadPhoto(partnershipUser, opsUserA.id)
    ).not.toThrow();
  });

  it("rejects logged-out requests on all storage endpoints with 401", async () => {
    mockGetServerSession.mockResolvedValue(null);

    const { POST: uploadUrlPost } = await import(
      "@/app/api/storage/upload-url/route"
    );
    const { POST: confirmPost } = await import(
      "@/app/api/storage/confirm/route"
    );
    const { GET: readUrlGet } = await import(
      "@/app/api/storage/read-url/route"
    );

    const res1 = await uploadUrlPost(
      new Request("http://localhost:3000/api/storage/upload-url", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res1.status).toBe(401);

    const res2 = await confirmPost(
      new Request("http://localhost:3000/api/storage/confirm", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res2.status).toBe(401);

    const res3 = await readUrlGet(
      new Request(
        "http://localhost:3000/api/storage/read-url?blobName=uploads/a/b.png"
      )
    );
    expect(res3.status).toBe(401);
  });

  it("requires AZURE_STORAGE_CONNECTION_STRING from environment variables", async () => {
    const { getStorageRuntime } = await import("@/modules/storage/blob");
    expect(() => getStorageRuntime({})).toThrowError(
      "AZURE_STORAGE_CONNECTION_STRING is not configured in environment variables."
    );
  });

  it("validates stored blob size, MIME type, and magic bytes", () => {
    expect(
      validateStoredBlobMetadata(
        { contentLength: 2048, contentType: "image/png", headerBytes: PNG_MAGIC },
        { contentType: "image/png", sizeBytes: 2048 }
      )
    ).toEqual({ ok: true });

    expect(
      validateStoredBlobMetadata(
        {
          contentLength: MAX_PHOTO_SIZE_BYTES + 100,
          contentType: "image/png",
          headerBytes: PNG_MAGIC,
        },
        { contentType: "image/png", sizeBytes: 2048 }
      ).ok
    ).toBe(false);

    expect(
      validateStoredBlobMetadata(
        {
          contentLength: 2048,
          contentType: "image/png",
          headerBytes: HTML_BYTES,
        },
        { contentType: "image/png", sizeBytes: 2048 }
      ).ok
    ).toBe(false);
  });

  it("deletes blob and rejects /api/storage/confirm when size, MIME, or magic bytes mismatch", async () => {
    mockGetServerSession.mockResolvedValue({
      sessionId: "sess-1",
      user: opsUserA,
    });

    const { POST: confirmPost } = await import(
      "@/app/api/storage/confirm/route"
    );

    const makeRequest = (blobName: string) =>
      new Request("http://localhost:3000/api/storage/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          blobName,
          fileName: "photo.png",
          contentType: "image/png",
          sizeBytes: 1024,
        }),
      });

    // 1. Missing blob
    mockInspectUploadedBlob.mockResolvedValueOnce(null);
    const missingRes = await confirmPost(
      makeRequest("uploads/user-ops-a/missing.png")
    );
    expect(missingRes.status).toBe(400);
    expect(mockDeleteBlob).not.toHaveBeenCalled();

    // 2. Oversized or mismatched size
    mockInspectUploadedBlob.mockResolvedValueOnce({
      contentLength: 5000,
      contentType: "image/png",
      headerBytes: PNG_MAGIC,
    });
    const wrongSizeRes = await confirmPost(
      makeRequest("uploads/user-ops-a/big.png")
    );
    expect(wrongSizeRes.status).toBe(400);
    expect(mockDeleteBlob).toHaveBeenCalledWith("uploads/user-ops-a/big.png");

    // 3. Spoofed HTML bytes claiming image/png
    mockDeleteBlob.mockClear();
    mockInspectUploadedBlob.mockResolvedValueOnce({
      contentLength: 1024,
      contentType: "image/png",
      headerBytes: HTML_BYTES,
    });
    const spoofedRes = await confirmPost(
      makeRequest("uploads/user-ops-a/spoof.png")
    );
    expect(spoofedRes.status).toBe(400);
    expect(mockDeleteBlob).toHaveBeenCalledWith(
      "uploads/user-ops-a/spoof.png"
    );

    // 4. Valid blob persists cleanly without deletion
    mockDeleteBlob.mockClear();
    mockInspectUploadedBlob.mockResolvedValueOnce({
      contentLength: 1024,
      contentType: "image/png",
      headerBytes: PNG_MAGIC,
    });
    mockUpsertPhoto.mockResolvedValueOnce({
      id: "photo-1",
      blobName: "uploads/user-ops-a/valid.png",
      fileName: "photo.png",
      contentType: "image/png",
      sizeBytes: 1024,
      uploadedById: opsUserA.id,
      createdAt: new Date("2026-12-05T12:00:00Z"),
    });
    const validRes = await confirmPost(
      makeRequest("uploads/user-ops-a/valid.png")
    );
    expect(validRes.status).toBe(200);
    expect(mockDeleteBlob).not.toHaveBeenCalled();
    expect(mockUpsertPhoto).toHaveBeenCalledTimes(1);
  });
});
