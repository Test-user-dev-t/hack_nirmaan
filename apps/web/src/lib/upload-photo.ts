import { apiPost } from "./api-client";

/** Upload one file straight to Blob storage with a short-lived link. Returns the blob name. */
export async function uploadPhoto(file: File): Promise<string> {
  const { uploadUrl, blobName } = await apiPost<{ uploadUrl: string; blobName: string }>(
    "/api/storage/upload-url",
    { fileName: file.name, contentType: file.type, sizeBytes: file.size }
  );
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "x-ms-blob-type": "BlockBlob", "Content-Type": file.type },
    body: file,
  });
  if (!response.ok) throw new Error("Direct upload to storage failed.");
  return blobName;
}
