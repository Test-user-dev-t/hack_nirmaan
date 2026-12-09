"use client";

import Image from "next/image";
import { Camera, ImagePlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_EVIDENCE_PHOTOS, uploadUrlRequestSchema } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { newFieldId, type DraftPhoto } from "./field-draft";
import { FieldCard, fieldMuted, fieldOutline } from "./field-ui";

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  return url ? (
    <div className="relative h-28">
      <Image src={url} alt={`Evidence preview: ${file.name}`} fill unoptimized className="object-cover" />
    </div>
  ) : null;
}

export function FieldPhotos({ photos, onChange, disabled }: {
  photos: DraftPhoto[];
  onChange: (photos: DraftPhoto[]) => void;
  disabled: boolean;
}) {
  const id = useId();
  const section = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const full = photos.length >= MAX_EVIDENCE_PHOTOS;

  useEffect(() => {
    if (window.location.hash === "#field-photos") section.current?.scrollIntoView({ block: "start" });
  }, []);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    const next = [...photos];
    const errors: string[] = [];
    for (const file of selected) {
      if (next.length >= MAX_EVIDENCE_PHOTOS) {
        errors.push(`Attach up to ${MAX_EVIDENCE_PHOTOS} photos.`);
        break;
      }
      const result = uploadUrlRequestSchema.safeParse({ fileName: file.name, contentType: file.type, sizeBytes: file.size });
      if (!result.success) {
        errors.push(`${file.name}: ${result.error.issues[0]?.message ?? "Choose another photo."}`);
        continue;
      }
      next.push({ id: newFieldId(), file, consentForReports: false });
    }
    setError(errors.join(" ") || null);
    if (next.length > photos.length) onChange(next);
  }

  return (
    <div ref={section} id="field-photos" className="scroll-mt-4">
      <FieldCard className="space-y-3">
        <h2 className="text-sm font-semibold">Field photo evidence</h2>
        {photos.map((photo, index) => (
          <div key={photo.id} className="overflow-hidden rounded-lg border border-[#d5d3c9] bg-[#faf9f6]">
            <Preview file={photo.file} />
            <div className="flex items-center justify-between gap-2 px-2">
              <span className="min-w-0 truncate text-[13px]" title={photo.file.name}>{photo.file.name}</span>
              <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Remove photo ${index + 1}`} disabled={disabled} onClick={() => onChange(photos.filter((item) => item.id !== photo.id))}>
                <X aria-hidden="true" />
              </Button>
            </div>
            <label className={cn("flex min-h-11 items-center gap-3 border-t border-[#d5d3c9] p-2 text-[13px]", fieldMuted)}>
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[#003629]"
                checked={photo.consentForReports}
                disabled={disabled}
                onChange={(event) => onChange(photos.map((item) => item.id === photo.id ? { ...item, consentForReports: event.target.checked } : item))}
              />
              Consent given to use photo {index + 1} in reports
            </label>
          </div>
        ))}
        {error ? <Alert id={`${id}-photo-error`} variant="error" role="alert">{error}</Alert> : null}
        {full ? <p className={cn("text-[13px]", fieldMuted)}>Maximum of {MAX_EVIDENCE_PHOTOS} photos attached.</p> : null}
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: "camera", label: "Take photo", Icon: Camera },
            { key: "attach", label: "Attach photo", Icon: ImagePlus },
          ].map(({ key, label, Icon }) => (
            <label key={key} htmlFor={`${id}-${key}`} className={cn(
              fieldOutline, "relative flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg border text-center text-[13px] font-medium focus-within:ring-2",
              (disabled || full) && "cursor-default opacity-50"
            )}>
              <input id={`${id}-${key}`} className="sr-only" type="file" accept={ALLOWED_IMAGE_MIME_TYPES.join(",")}
                aria-describedby={error ? `${id}-photo-error` : undefined}
                capture={key === "camera" ? "environment" : undefined} multiple={key === "attach"} disabled={disabled || full} onChange={pick} />
              <Icon className="size-4 shrink-0" aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
      </FieldCard>
    </div>
  );
}
