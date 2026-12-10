import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from "@azure/storage-blob";
import type { BlobClient, ContainerClient } from "@azure/storage-blob";
import type { StoredBlobMetadata } from "./validation";

const SAS_TTL_MINUTES = 5;
const DEFAULT_CONTAINER = "nirman-uploads";

export interface StorageRuntime {
  serviceClient: BlobServiceClient;
  credential: StorageSharedKeyCredential;
  containerName: string;
  publicEndpoint: string;
  isHttpEndpoint: boolean;
}

export interface SasUrlResult {
  url: string;
  expiresAt: string;
}

function parseConnectionStringParts(connectionString: string): {
  accountName: string;
  accountKey: string;
  blobEndpoint: string;
} {
  const parts = new Map<string, string>();
  for (const segment of connectionString.split(";")) {
    const idx = segment.indexOf("=");
    if (idx > 0) {
      parts.set(segment.slice(0, idx), segment.slice(idx + 1));
    }
  }

  const accountName = parts.get("AccountName");
  const accountKey = parts.get("AccountKey");
  if (!accountName || !accountKey) {
    throw new Error(
      "AZURE_STORAGE_CONNECTION_STRING must include AccountName and AccountKey."
    );
  }

  const protocol = parts.get("DefaultEndpointsProtocol") ?? "https";
  const endpointSuffix = parts.get("EndpointSuffix") ?? "core.windows.net";
  const blobEndpoint =
    parts.get("BlobEndpoint") ??
    `${protocol}://${accountName}.blob.${endpointSuffix}`;

  return { accountName, accountKey, blobEndpoint };
}

/** Build the Azure Blob / Azurite runtime client strictly from environment variables. */
export function getStorageRuntime(
  env: Record<string, string | undefined> = process.env
): StorageRuntime {
  const containerName =
    env.AZURE_STORAGE_CONTAINER?.trim() || DEFAULT_CONTAINER;
  const connectionString = env.AZURE_STORAGE_CONNECTION_STRING?.trim() || "";

  if (!connectionString) {
    throw new Error(
      "AZURE_STORAGE_CONNECTION_STRING is not configured in environment variables."
    );
  }

  const parsed = parseConnectionStringParts(connectionString);
  const credential = new StorageSharedKeyCredential(
    parsed.accountName,
    parsed.accountKey
  );
  const serviceClient = new BlobServiceClient(parsed.blobEndpoint, credential);
  const publicEndpoint = (
    env.AZURE_STORAGE_PUBLIC_ENDPOINT?.trim() || parsed.blobEndpoint
  ).replace(/\/+$/, "");

  return {
    serviceClient,
    credential,
    containerName,
    publicEndpoint,
    isHttpEndpoint: publicEndpoint.startsWith("http://"),
  };
}

let containerInitialized = false;

/**
 * Local-only bootstrap for Azurite: creates the private container and CORS rules.
 * In production Azure deployments, Bicep provisions the container and CORS instead.
 */
export async function ensureLocalContainerAndCors(
  runtime: StorageRuntime
): Promise<void> {
  if (
    containerInitialized ||
    process.env.AZURE_STORAGE_BOOTSTRAP_LOCAL !== "true"
  ) {
    return;
  }

  const containerClient = runtime.serviceClient.getContainerClient(
    runtime.containerName
  );
  // No public access level: blobs remain strictly private.
  await containerClient.createIfNotExists();

  const corsOrigins =
    process.env.BLOB_CORS_ORIGINS?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";

  if (corsOrigins) {
    await runtime.serviceClient.setProperties({
      cors: [
        {
          allowedOrigins: corsOrigins,
          allowedMethods: "GET,PUT,HEAD,OPTIONS",
          allowedHeaders: "*",
          exposedHeaders: "*",
          maxAgeInSeconds: 3600,
        },
      ],
    });
  }

  containerInitialized = true;
}

function buildPublicBlobUrl(
  publicEndpoint: string,
  containerName: string,
  blobName: string,
  sasToken: string
): string {
  const encodedPath = blobName
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${publicEndpoint}/${encodeURIComponent(containerName)}/${encodedPath}?${sasToken}`;
}

/** Issue a short-lived create-only SAS URL for the browser's single PUT. */
export async function createUploadSasUrl(
  blobName: string,
  contentType: string
): Promise<SasUrlResult> {
  const runtime = getStorageRuntime();
  await ensureLocalContainerAndCors(runtime);

  const expiresOn = new Date(Date.now() + SAS_TTL_MINUTES * 60 * 1000);
  const startsOn = new Date(Date.now() - 60 * 1000);

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName: runtime.containerName,
      blobName,
      permissions: BlobSASPermissions.parse("c"),
      startsOn,
      expiresOn,
      contentType,
      protocol: runtime.isHttpEndpoint
        ? SASProtocol.HttpsAndHttp
        : SASProtocol.Https,
    },
    runtime.credential
  ).toString();

  return {
    url: buildPublicBlobUrl(
      runtime.publicEndpoint,
      runtime.containerName,
      blobName,
      sasToken
    ),
    expiresAt: expiresOn.toISOString(),
  };
}

async function readStreamPrefix(
  stream: NodeJS.ReadableStream | undefined,
  maxBytes: number
): Promise<Uint8Array> {
  if (!stream) {
    return new Uint8Array(0);
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    chunks.push(buf);
    total += buf.length;
    if (total >= maxBytes) {
      break;
    }
  }
  return Buffer.concat(chunks, total).subarray(0, maxBytes);
}

export function uploadsContainer(): ContainerClient {
  const runtime = getStorageRuntime();
  return runtime.serviceClient.getContainerClient(runtime.containerName);
}

export function hasStorageStatus(error: unknown, status: number): boolean {
  return typeof error === "object" && error !== null && "statusCode" in error && error.statusCode === status;
}

export async function getBlobProperties(blob: BlobClient) {
  try {
    return await blob.getProperties();
  } catch (error) {
    if (hasStorageStatus(error, 404)) return null;
    throw error;
  }
}

export interface InspectedBlob extends StoredBlobMetadata {
  etag: string;
  lastModified: Date;
}

/** Read the properties and magic bytes of the same Blob revision. */
export async function inspectUploadedBlob(blobName: string): Promise<InspectedBlob | null> {
  const blob = uploadsContainer().getBlobClient(blobName);
  const properties = await getBlobProperties(blob);
  if (!properties) return null;
  const { etag, lastModified, contentType, contentLength = 0 } = properties;
  if (!etag || !lastModified) throw new Error("Blob revision information is missing.");

  const download = contentLength > 0
    ? await blob.download(0, Math.min(12, contentLength), { conditions: { ifMatch: etag } })
    : undefined;
  return {
    contentLength,
    contentType,
    headerBytes: await readStreamPrefix(download?.readableStreamBody, 12),
    etag,
    lastModified,
  };
}

/** Delete an invalid or rejected blob from storage. */
export async function deleteBlob(blobName: string, etag?: string): Promise<void> {
  await uploadsContainer().getBlobClient(blobName).deleteIfExists({ conditions: { ifMatch: etag } });
}

/** Issue a short-lived read-only SAS URL for an authorized user. */
export async function createReadSasUrl(blobName: string): Promise<SasUrlResult> {
  const runtime = getStorageRuntime();
  const expiresOn = new Date(Date.now() + SAS_TTL_MINUTES * 60 * 1000);
  const startsOn = new Date(Date.now() - 60 * 1000);

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName: runtime.containerName,
      blobName,
      permissions: BlobSASPermissions.parse("r"),
      startsOn,
      expiresOn,
      protocol: runtime.isHttpEndpoint
        ? SASProtocol.HttpsAndHttp
        : SASProtocol.Https,
    },
    runtime.credential
  ).toString();

  return {
    url: buildPublicBlobUrl(
      runtime.publicEndpoint,
      runtime.containerName,
      blobName,
      sasToken
    ),
    expiresAt: expiresOn.toISOString(),
  };
}

/** Write a file the server produced (for example a report PDF) to private storage. */
export async function uploadBlob(blobName: string, body: Buffer, contentType: string): Promise<void> {
  const runtime = getStorageRuntime();
  // A report can be the first thing ever stored, before any photo upload created the container.
  await ensureLocalContainerAndCors(runtime);
  const blob = runtime.serviceClient.getContainerClient(runtime.containerName).getBlockBlobClient(blobName);
  await blob.uploadData(body, { blobHTTPHeaders: { blobContentType: contentType } });
}

/** Read a whole blob into memory. Only for small files (report PDFs, evidence photos). */
export async function downloadBlob(blobName: string): Promise<Buffer> {
  const runtime = getStorageRuntime();
  return runtime.serviceClient.getContainerClient(runtime.containerName).getBlobClient(blobName).downloadToBuffer();
}
