import { apiPost } from "./api-client";

/** PUT the file with XMLHttpRequest, because fetch cannot report upload progress. */
function putWithProgress(url: string, file: File, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-ms-blob-type", "BlockBlob");
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Direct upload to storage failed.")));
    xhr.onerror = () => reject(new Error("Direct upload to storage failed."));
    xhr.send(file);
  });
}

/** Upload one file straight to Blob storage with a short-lived link. Returns the blob name. */
export async function uploadPhoto(file: File, onProgress?: (percent: number) => void): Promise<string> {
  const { uploadUrl, blobName } = await apiPost<{ uploadUrl: string; blobName: string }>(
    "/api/storage/upload-url",
    { fileName: file.name, contentType: file.type, sizeBytes: file.size }
  );
  onProgress?.(0);
  await putWithProgress(uploadUrl, file, onProgress);
  onProgress?.(100);
  return blobName;
}
