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
} from "@/modules/storage/validation";

const mockGetServerSession = vi.fn();

vi.mock("@/modules/auth/session", () => ({
  getServerSession: () => mockGetServerSession(),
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
});
