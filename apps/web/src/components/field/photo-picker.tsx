"use client";

import { Camera, ImagePlus, RotateCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ALLOWED_IMAGE_MIME_TYPES, uploadUrlRequestSchema } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { newClientId, type FieldPhoto } from "./update-draft";

export type PhotoStatus = Record<string, { progress?: number; error?: string }>;

export function PhotoPicker({ photos, limit, status, online, allowConsent = true, onChange, onUpload }: {
  photos: FieldPhoto[];
  limit: number;
  status: PhotoStatus;
  online: boolean;
  allowConsent?: boolean;
  onChange: (photos: FieldPhoto[]) => void;
  onUpload: (photo: FieldPhoto) => void;
}) {
  const [error, setError] = useState("");
  const accept = ALLOWED_IMAGE_MIME_TYPES.join(",");

  function pick(files: FileList | null) {
    const selected: FieldPhoto[] = [];
    const failures: string[] = [];
    for (const file of Array.from(files ?? [])) {
      const result = uploadUrlRequestSchema.safeParse({ fileName: file.name, sizeBytes: file.size, contentType: file.type });
      if (!result.success) {
        failures.push(`${file.name}: ${result.error.issues[0]?.message ?? "Choose a different photo."}`);
      } else if (photos.length + selected.length < limit) {
        selected.push({ id: newClientId(), file, contentType: result.data.contentType, consentForReports: false });
      } else {
        failures.push(`You can add up to ${limit} ${limit === 1 ? "photo" : "photos"}.`);
        break;
      }
    }
    setError(failures.join(" "));
    if (!selected.length) return;
    onChange([...photos, ...selected]);
    if (online) selected.forEach(onUpload);
  }

  return (
    <div className="space-y-3">
      {photos.length < limit ? (
        <div className="grid grid-cols-2 gap-2">
          {[{ label: "Take photo", Icon: Camera, capture: "environment" as const },
            { label: "Choose photo", Icon: ImagePlus, capture: undefined }].map(({ label, Icon, capture }) => (
            <label key={label} className={`${buttonVariants({ variant: "outline" })} min-h-12 cursor-pointer px-2 focus-within:ring-2 focus-within:ring-indigo-600`}>
              <Icon aria-hidden="true" />{label}
              <input type="file" className="sr-only" accept={accept} capture={capture} multiple={!capture && limit > 1}
                onChange={(event) => { pick(event.target.files); event.target.value = ""; }} />
            </label>
          ))}
        </div>
      ) : null}
      {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
      {photos.length > 0 ? <ul className="space-y-3">
        {photos.map((photo, index) => {
          const transfer = status[photo.id];
          return (
            <li key={photo.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <PhotoPreview file={photo.file} />
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm font-medium">{photo.file.name}</p>
                  <p className="text-sm text-slate-600">
                    {transfer?.progress !== undefined ? `Uploading ${transfer.progress}%` :
                      transfer?.error ? "Upload failed" : photo.upload ? "Uploaded" : "Ready to upload"}
                  </p>
                </div>
                <Button type="button" size="icon" variant="ghost" className="size-11"
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => onChange(photos.filter((item) => item.id !== photo.id))}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              {transfer?.progress !== undefined ?
                <progress className="h-2 w-full accent-indigo-600" max={100} value={transfer.progress} aria-label={`Uploading photo ${index + 1}`} /> : null}
              {transfer?.error ? (
                <div className="space-y-1">
                  <p role="alert" className="text-sm text-red-800">{transfer.error}</p>
                  <Button type="button" variant="outline" disabled={!online} onClick={() => onUpload(photo)} className="min-h-11">
                    <RotateCw aria-hidden="true" /> Retry upload
                  </Button>
                </div>
              ) : null}
              {!transfer?.error && transfer?.progress === undefined && !photo.upload && online ? (
                <Button type="button" variant="outline" className="min-h-11" onClick={() => onUpload(photo)}>Upload photo</Button>
              ) : null}
              {allowConsent ? (
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
                  <span>Consent to share in reports<span className="sr-only"> for photo {index + 1}</span></span>
                  <input type="checkbox" role="switch" checked={photo.consentForReports}
                    onChange={(event) => onChange(photos.map((item) => item.id === photo.id
                      ? { ...item, consentForReports: event.target.checked } : item))}
                    className="size-5 shrink-0 accent-indigo-700" />
                </label>
              ) : null}
            </li>
          );
        })}
      </ul> : null}
    </div>
  );
}

function PhotoPreview({ file }: { file: File }) {
  const preview = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    if (preview.current) preview.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  // A local Blob preview is already sized and does not need Next image processing.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={preview} alt="" className="size-12 shrink-0 rounded object-cover" />;
}
