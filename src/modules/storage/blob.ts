import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from "@azure/storage-blob";

const SAS_TTL_MINUTES = 5;
const DEFAULT_CONTAINER = "nirman-uploads";

// Standard public Azurite emulator credentials documented by Microsoft.
const AZURITE_ACCOUNT_NAME = "devstoreaccount1";
const AZURITE_ACCOUNT_KEY =
  "Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==";

export interface StorageRuntime {
  serviceClient: BlobServiceClient;
  credential: StorageSharedKeyCredential;
  containerName: string;
  publicEndpoint: string;
  isEmulator: boolean;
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

/** Build the Azure Blob / Azurite runtime client from environment variables. */
export function getStorageRuntime(): StorageRuntime {
  const containerName =
    process.env.AZURE_STORAGE_CONTAINER?.trim() || DEFAULT_CONTAINER;
  const connectionString =
    process.env.AZURE_STORAGE_CONNECTION_STRING?.trim() || "";

  if (connectionString) {
    const parsed = parseConnectionStringParts(connectionString);
    const credential = new StorageSharedKeyCredential(
      parsed.accountName,
      parsed.accountKey
    );
    const serviceClient = new BlobServiceClient(parsed.blobEndpoint, credential);
    const publicEndpoint = (
      process.env.AZURE_STORAGE_PUBLIC_ENDPOINT?.trim() || parsed.blobEndpoint
    ).replace(/\/+$/, "");

    return {
      serviceClient,
      credential,
      containerName,
      publicEndpoint,
      isEmulator: parsed.blobEndpoint.startsWith("http://"),
    };
  }

  if (process.env.AZURE_STORAGE_EMULATOR === "true") {
    const internalEndpoint = (
      process.env.AZURE_STORAGE_BLOB_ENDPOINT?.trim() ||
      "http://127.0.0.1:10000/devstoreaccount1"
    ).replace(/\/+$/, "");
    const publicEndpoint = (
      process.env.AZURE_STORAGE_PUBLIC_ENDPOINT?.trim() || internalEndpoint
    ).replace(/\/+$/, "");
    const credential = new StorageSharedKeyCredential(
      AZURITE_ACCOUNT_NAME,
      AZURITE_ACCOUNT_KEY
    );
    const serviceClient = new BlobServiceClient(internalEndpoint, credential);
    return {
      serviceClient,
      credential,
      containerName,
      publicEndpoint,
      isEmulator: true,
    };
  }

  throw new Error(
    "Storage is not configured. Set AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_EMULATOR=true."
  );
}

let containerInitialized = false;

/** Ensure the private blob container and browser-upload CORS rules exist. */
export async function ensurePrivateContainer(
  runtime: StorageRuntime
): Promise<void> {
  if (containerInitialized) {
    return;
  }

  const containerClient = runtime.serviceClient.getContainerClient(
    runtime.containerName
  );
  // No public access level: blobs remain strictly private.
  await containerClient.createIfNotExists();

  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const allowedOrigins = Array.from(
    new Set([appOrigin, "http://localhost:3000", "http://127.0.0.1:3000"])
  ).join(",");

  await runtime.serviceClient.setProperties({
    cors: [
      {
        allowedOrigins,
        allowedMethods: "GET,PUT,HEAD,OPTIONS",
        allowedHeaders: "*",
        exposedHeaders: "*",
        maxAgeInSeconds: 3600,
      },
    ],
  });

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

/** Issue a short-lived write-only SAS URL so the browser can upload directly to Blob storage. */
export async function createUploadSasUrl(
  blobName: string,
  contentType: string
): Promise<SasUrlResult> {
  const runtime = getStorageRuntime();
  await ensurePrivateContainer(runtime);

  const expiresOn = new Date(Date.now() + SAS_TTL_MINUTES * 60 * 1000);
  const startsOn = new Date(Date.now() - 60 * 1000);

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName: runtime.containerName,
      blobName,
      permissions: BlobSASPermissions.parse("cw"),
      startsOn,
      expiresOn,
      contentType,
      protocol: runtime.isEmulator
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

/** Check whether a blob has actually been uploaded into the private container. */
export async function blobExists(blobName: string): Promise<boolean> {
  const runtime = getStorageRuntime();
  const containerClient = runtime.serviceClient.getContainerClient(
    runtime.containerName
  );
  const blobClient = containerClient.getBlobClient(blobName);
  return blobClient.exists();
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
      protocol: runtime.isEmulator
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
