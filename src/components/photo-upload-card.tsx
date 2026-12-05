"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Upload } from "lucide-react";
import type { PhotoRecord } from "@/modules/storage/queries";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
} from "@/modules/storage/validation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PhotoUploadCardProps {
  initialPhotos: PhotoRecord[];
}

interface UploadUrlResponse {
  uploadUrl: string;
  blobName: string;
}

interface ConfirmResponse {
  photo: PhotoRecord;
}

interface ReadUrlResponse {
  readUrl: string;
}

/** Direct-to-Blob photo upload widget using short-lived read and write SAS URLs. */
export function PhotoUploadCard({ initialPhotos }: PhotoUploadCardProps) {
  const [photos, setPhotos] = useState<PhotoRecord[]>(initialPhotos);
  const [readUrls, setReadUrls] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadReadUrls(): Promise<void> {
      const missing = photos.filter((photo) => !readUrls[photo.blobName]);
      if (missing.length === 0) {
        return;
      }

      const entries = await Promise.all(
        missing.map(async (photo): Promise<[string, string] | null> => {
          const response = await fetch(
            `/api/storage/read-url?blobName=${encodeURIComponent(photo.blobName)}`
          );
          if (!response.ok) {
            return null;
          }
          const data = (await response.json()) as ReadUrlResponse;
          return [photo.blobName, data.readUrl];
        })
      );

      if (!active) {
        return;
      }

      setReadUrls((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          if (entry) {
            next[entry[0]] = entry[1];
          }
        }
        return next;
      });
    }

    void loadReadUrls();
    return () => {
      active = false;
    };
  }, [photos, readUrls]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    setErrorMessage(null);
    setStatusMessage(null);
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!selectedFile) {
      setErrorMessage("Please choose a photo before uploading.");
      return;
    }

    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        selectedFile.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setErrorMessage("Only JPEG, PNG, and WebP photos are supported.");
      return;
    }

    if (selectedFile.size <= 0 || selectedFile.size > MAX_PHOTO_SIZE_BYTES) {
      setErrorMessage("Photo must be between 1 byte and 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const sasResponse = await fetch("/api/storage/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          contentType: selectedFile.type,
          sizeBytes: selectedFile.size,
        }),
      });

      if (!sasResponse.ok) {
        const err = (await sasResponse.json()) as { error?: string };
        setErrorMessage(err.error ?? "Could not start upload.");
        return;
      }

      const { uploadUrl, blobName } =
        (await sasResponse.json()) as UploadUrlResponse;

      const putResponse = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "x-ms-blob-type": "BlockBlob",
          "Content-Type": selectedFile.type,
        },
        body: selectedFile,
      });

      if (!putResponse.ok) {
        setErrorMessage("Direct upload to storage failed. Please try again.");
        return;
      }

      const confirmResponse = await fetch("/api/storage/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blobName,
          fileName: selectedFile.name,
          contentType: selectedFile.type,
          sizeBytes: selectedFile.size,
        }),
      });

      if (!confirmResponse.ok) {
        const err = (await confirmResponse.json()) as { error?: string };
        setErrorMessage(err.error ?? "Could not save photo record.");
        return;
      }

      const { photo } = (await confirmResponse.json()) as ConfirmResponse;
      setPhotos((prev) => [photo, ...prev]);
      setSelectedFile(null);
      setStatusMessage("Photo uploaded securely.");
    } catch {
      setErrorMessage("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity photo storage check</CardTitle>
        <CardDescription>
          Photos upload directly to private Blob storage using short-lived access
          links.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="photo-upload-input">
              Activity photo (JPEG, PNG, or WebP, max 10 MB)
            </Label>
            <Input
              id="photo-upload-input"
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
            />
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900"
            >
              {statusMessage}
            </div>
          ) : null}

          <Button type="submit" disabled={uploading}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{uploading ? "Uploading..." : "Upload photo"}</span>
          </Button>
        </form>

        <div className="space-y-3">
          <h3 className="text-sm font-medium text-slate-900">
            Uploaded photos ({photos.length})
          </h3>
          {photos.length === 0 ? (
            <p className="text-sm text-slate-500">No photos uploaded yet.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {photos.map((photo) => {
                const src = readUrls[photo.blobName];
                return (
                  <li
                    key={photo.id}
                    className="overflow-hidden rounded-md border border-slate-200 bg-slate-50"
                  >
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={src}
                        alt={photo.fileName}
                        className="h-40 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-40 items-center justify-center text-xs text-slate-500">
                        Loading preview...
                      </div>
                    )}
                    <div className="p-2 text-xs text-slate-700">
                      <p className="truncate font-medium">{photo.fileName}</p>
                      <p className="text-slate-500">
                        {Math.max(1, Math.round(photo.sizeBytes / 1024))} KB
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
