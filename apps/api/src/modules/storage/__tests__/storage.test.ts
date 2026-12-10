import { MAX_PHOTO_SIZE_BYTES, uploadUrlRequestSchema } from "@nirman/shared";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import {
  assertCanReadPhoto,
  assertOwnedBlobKey,
} from "@/modules/storage/service";
import {
  sanitizeFileName,
  validateStoredBlobMetadata,
} from "@/modules/storage/validation";

const mockGetServerSession = vi.fn();
const mockInspectUploadedBlob = vi.fn();
const mockDeleteBlob = vi.fn();
const mockCreatePhoto = vi.fn();

vi.mock("@/modules/auth/session", () => ({
  resolveSession: async () => ({ session: await mockGetServerSession(), setCookies: [] }),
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

vi.mock("@/lib/db", () => {
  const db = {
    $executeRaw: async () => 0,
    auditLog: { findFirst: async () => null, create: async () => ({}) },
    evidence: { findUnique: async () => null },
    uploadedPhoto: {
      findUnique: async () => null,
      create: (...args: unknown[]) => mockCreatePhoto(...args),
    },
  };
  return { prisma: { ...db, $transaction: async (run: (client: typeof db) => Promise<unknown>) => run(db) } };
});

const opsUserA: AuthenticatedUser = {
  id: "user-ops-a",
  email: "ops-a@nirman.org",
  name: "Ops A",
  role: "ops",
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

  });

  it("refuses a photo read to a logged-out caller before touching the database", async () => {
    await expect(assertCanReadPhoto(null, { blobName: "uploads/user-ops-a/file.png", uploadedById: opsUserA.id })).rejects.toBeInstanceOf(
      AuthorizationError
    );
    // Who may read which photo (own uploads, partnership by project membership) is tested against
    // Postgres in modules/hardening.
  });

  it("rejects logged-out requests on all storage endpoints with 401", async () => {
    mockGetServerSession.mockResolvedValue(null);

    const { createApp } = await import("@/app");
    const app = createApp();

    const res1 = await request(app).post("/api/storage/upload-url").send({});
    expect(res1.status).toBe(401);

    const res2 = await request(app).post("/api/storage/confirm").send({});
    expect(res2.status).toBe(401);

    const res3 = await request(app).get("/api/storage/read-url?blobName=uploads/a/b.png");
    expect(res3.status).toBe(401);
    expect(res3.body).toEqual({
      error: { code: "unauthenticated", message: "Authentication required." },
    });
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

    const { createApp } = await import("@/app");
    const app = createApp();

    const confirm = (blobName: string) =>
      request(app)
        .post("/api/storage/confirm")
        .send({ blobName, fileName: "photo.png", contentType: "image/png", sizeBytes: 1024 });

    // 1. Missing blob
    mockInspectUploadedBlob.mockResolvedValueOnce(null);
    const missingRes = await confirm("uploads/user-ops-a/missing.png");
    expect(missingRes.status).toBe(400);
    expect(mockDeleteBlob).not.toHaveBeenCalled();

    // 2. Oversized or mismatched size
    mockInspectUploadedBlob.mockResolvedValueOnce({
      etag: "big",
      contentLength: 5000,
      contentType: "image/png",
      headerBytes: PNG_MAGIC,
    });
    const wrongSizeRes = await confirm("uploads/user-ops-a/big.png");
    expect(wrongSizeRes.status).toBe(400);
    expect(mockDeleteBlob).toHaveBeenCalledWith("uploads/user-ops-a/big.png", "big");

    // 3. Spoofed HTML bytes claiming image/png
    mockDeleteBlob.mockClear();
    mockInspectUploadedBlob.mockResolvedValueOnce({
      etag: "spoof",
      contentLength: 1024,
      contentType: "image/png",
      headerBytes: HTML_BYTES,
    });
    const spoofedRes = await confirm("uploads/user-ops-a/spoof.png");
    expect(spoofedRes.status).toBe(400);
    expect(mockDeleteBlob).toHaveBeenCalledWith(
      "uploads/user-ops-a/spoof.png", "spoof"
    );

    // 4. Valid blob persists cleanly without deletion
    mockDeleteBlob.mockClear();
    mockInspectUploadedBlob.mockResolvedValueOnce({
      etag: "valid",
      contentLength: 1024,
      contentType: "image/png",
      headerBytes: PNG_MAGIC,
    });
    mockCreatePhoto.mockResolvedValueOnce({
      id: "photo-1",
      blobName: "uploads/user-ops-a/valid.png",
      fileName: "photo.png",
      contentType: "image/png",
      sizeBytes: 1024,
      uploadedById: opsUserA.id,
      createdAt: new Date("2026-12-05T12:00:00Z"),
    });
    const validRes = await confirm("uploads/user-ops-a/valid.png");
    expect(validRes.status).toBe(200);
    expect(mockDeleteBlob).not.toHaveBeenCalled();
    expect(mockCreatePhoto).toHaveBeenCalledTimes(1);
  });
});
