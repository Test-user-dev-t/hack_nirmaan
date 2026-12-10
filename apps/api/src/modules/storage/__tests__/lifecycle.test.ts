import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { BlobClient, ContainerClient } from "@azure/storage-blob";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ConfirmUploadInput, UploadUrlRequest } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { createApp } from "@/app";
import { uploadsContainer } from "../blob";
import { cleanAbandonedUploads } from "../cleanup";
import { UPLOAD_ENTITY, UPLOAD_RETENTION_MS } from "../lifecycle";
import { verifyUploadedPhoto } from "../verify";

const user = { id: "u5-ops", role: "ops" as const, name: "Upload owner", email: "u5-ops@nirman.org" };
const prefix = `uploads/${user.id}/`;
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3]);
const input: UploadUrlRequest = { fileName: "photo.png", contentType: "image/png", sizeBytes: png.length };
const azurite = process.env.TEST_AZURITE_CONNECTION_STRING;
const sdkKey = "DefaultEndpointsProtocol=http;AccountName=testaccount;AccountKey=dGVzdGtleQ==;BlobEndpoint=http://localhost:10000/testaccount";

vi.mock("@/modules/auth/session", () => ({
  resolveSession: async () => ({ session: { user, sessionId: "session" }, setCookies: [] }),
}));

const blobs = new Map<string, { etag: string; lastModified: Date; body: Buffer }>();

function stubAzureSdk() {
  function current(name: string) {
    const blob = blobs.get(name);
    if (!blob) throw Object.assign(new Error("Missing blob"), { statusCode: 404 });
    return blob;
  }

  vi.spyOn(BlobClient.prototype, "getProperties").mockImplementation(async function (this: BlobClient) {
    const blob = current(this.name);
    return { ...blob, contentType: input.contentType, contentLength: blob.body.length } as unknown as Awaited<ReturnType<BlobClient["getProperties"]>>;
  });
  vi.spyOn(BlobClient.prototype, "download").mockImplementation(async function (this: BlobClient, _offset, _count, options) {
    const blob = current(this.name);
    expect(options?.conditions?.ifMatch).toBe(blob.etag);
    return { readableStreamBody: Readable.from([blob.body]) } as unknown as Awaited<ReturnType<BlobClient["download"]>>;
  });
  vi.spyOn(BlobClient.prototype, "deleteIfExists").mockImplementation(async function (this: BlobClient, options) {
    expect(options?.conditions?.ifMatch).toBe(current(this.name).etag);
    return { succeeded: blobs.delete(this.name) } as Awaited<ReturnType<BlobClient["deleteIfExists"]>>;
  });
  vi.spyOn(ContainerClient.prototype, "listBlobsFlat").mockImplementation(function (options) {
    const entries = async function* () {
      for (const [name, properties] of blobs) {
        if (name.startsWith(options?.prefix ?? "")) yield { name, properties };
      }
    };
    return entries() as unknown as ReturnType<ContainerClient["listBlobsFlat"]>;
  });
}

async function putPrivileged(blobName: string, body = png) {
  if (azurite) {
    await uploadsContainer().getBlockBlobClient(blobName).upload(body, body.length, {
      blobHTTPHeaders: { blobContentType: input.contentType },
    });
  } else {
    blobs.set(blobName, { body, lastModified: new Date(), etag: randomUUID() });
  }
}

async function exists(blobName: string) {
  return azurite ? uploadsContainer().getBlobClient(blobName).exists() : blobs.has(blobName);
}

function putWithSas(url: string) {
  return fetch(url, { method: "PUT", headers: { "x-ms-blob-type": "BlockBlob", "Content-Type": input.contentType }, body: new Uint8Array(png) });
}

function metadata(blobName: string): ConfirmUploadInput {
  return { ...input, blobName };
}

function audit(blobName: string, action: string) {
  return prisma.auditLog.count({ where: { entityType: UPLOAD_ENTITY, entityId: blobName, action } });
}

describe(`upload lifecycle (Postgres and ${azurite ? "Azurite" : "Blob SDK doubles"})`, () => {
  const app = createApp();
  const client = request(app);

  async function issue(): Promise<{ blobName: string; uploadUrl: string; expiresAt: string }> {
    const response = await client.post("/api/storage/upload-url").send(input).expect(200);
    return response.body;
  }

  beforeAll(async () => {
    vi.stubEnv("AZURE_STORAGE_CONNECTION_STRING", azurite ?? sdkKey);
    vi.stubEnv("AZURE_STORAGE_PUBLIC_ENDPOINT", "");
    vi.stubEnv("AZURE_STORAGE_CONTAINER", `u5-${randomUUID()}`);
    vi.stubEnv("AZURE_STORAGE_BOOTSTRAP_LOCAL", "false");
    await prisma.$executeRaw`TRUNCATE TABLE "audit_log", "uploaded_photo", "user" CASCADE`;
    await prisma.user.create({ data: user });
    if (azurite) await uploadsContainer().create();
    else stubAzureSdk();
  });

  afterAll(async () => {
    if (azurite) await uploadsContainer().deleteIfExists();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await prisma.$executeRaw`TRUNCATE TABLE "audit_log", "uploaded_photo", "user" CASCADE`;
    await prisma.$disconnect();
  });

  it("signs a five-minute create-only link and pins the verified ETag", async () => {
    const { blobName, uploadUrl, expiresAt } = await issue();
    const sas = new URL(uploadUrl).searchParams;
    expect(sas.get("sp")).toBe("c");
    expect(sas.get("sr")).toBe("b");
    expect(Date.parse(expiresAt) - Date.now()).toBeGreaterThan(0);
    expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(300_000);
    expect(await audit(blobName, "issue")).toBe(1);

    if (azurite) expect((await putWithSas(uploadUrl)).status).toBe(201);
    else await putPrivileged(blobName);

    const confirm = () => client.post("/api/storage/confirm").send(metadata(blobName));
    const first = await confirm().expect(200);
    const retry = await confirm().expect(200);
    expect(retry.body.photo).toEqual(first.body.photo);
    expect(await audit(blobName, "confirm")).toBe(1);

    if (azurite) expect((await putWithSas(uploadUrl)).status).toBe(403);

    const differentPng = Buffer.from(png);
    differentPng[differentPng.length - 1] = 4;
    await putPrivileged(blobName, differentPng);
    const changed = await confirm().expect(409);
    expect(changed.body.error.code).toBe("conflict");
    expect(await audit(blobName, "confirm")).toBe(1);
    expect(await exists(blobName)).toBe(true);
  });

  it("expires unused links and deletes aged unreferenced blobs while retaining verified and referenced files", async () => {
    const { blobName: unused } = await issue();
    const { blobName: abandoned } = await issue();
    const referenced = `${prefix}legacy-evidence.png`;
    const saved = `${prefix}legacy-confirmed.png`;
    const verified = `${prefix}verified.png`;
    const legacy = `${prefix}legacy-orphan.png`;
    const report = "reports/project/report.pdf";
    for (const blobName of [abandoned, referenced, saved, verified, legacy, report]) {
      await putPrivileged(blobName);
    }
    await prisma.uploadedPhoto.create({ data: { ...metadata(saved), uploadedById: user.id } });
    await verifyUploadedPhoto(user, metadata(verified));
    const date = new Date("2026-10-01");
    await prisma.project.create({
      data: {
        code: "U5", name: "Upload test", startDate: date, endDate: date, createdById: user.id,
        submissions: { create: {
          periodStart: date, periodEnd: date, submittedById: user.id,
          evidence: { create: {
            ...input, blobKey: referenced, uploadedById: user.id,
          } },
        } },
      },
    });

    expect(await cleanAbandonedUploads()).toEqual({ checked: 0, deleted: 0, expiredWithoutBlob: 0, failed: 0 });
    const tomorrow = new Date(Date.now() + UPLOAD_RETENTION_MS + 1000);
    expect(await cleanAbandonedUploads(tomorrow)).toMatchObject({ deleted: 2, expiredWithoutBlob: 1, failed: 0 });
    for (const blobName of [unused, abandoned, legacy]) {
      expect(await exists(blobName)).toBe(false);
      expect(await audit(blobName, "expire")).toBe(1);
    }
    for (const blobName of [referenced, saved, verified, report]) {
      expect(await exists(blobName)).toBe(true);
      expect(await audit(blobName, "expire")).toBe(0);
    }
    expect(await cleanAbandonedUploads(tomorrow)).toMatchObject({ deleted: 0, expiredWithoutBlob: 0, failed: 0 });
  });
});
