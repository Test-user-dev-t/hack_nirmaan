"use client";

import type { ChangeEvent } from "react";
import { Trash2 } from "lucide-react";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_EVIDENCE_PHOTOS, uploadUrlRequestSchema } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PhotoDraft } from "@/lib/submission-form";

interface PhotoFieldsProps {
  photos: PhotoDraft[];
  error: string | undefined;
  onChange: (photos: PhotoDraft[]) => void;
  onError: (message: string) => void;
}

/** Choose evidence photos and record consent for each one. */
export function PhotoFields({ photos, error, onChange, onError }: PhotoFieldsProps) {
  function addFiles(event: ChangeEvent<HTMLInputElement>): void {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    const accepted: PhotoDraft[] = [];
    let problem = "";
    for (const file of chosen) {
      const check = uploadUrlRequestSchema.safeParse({
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      });
      if (check.success) accepted.push({ key: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, file, consent: false });
      else problem = `${file.name}: ${check.error.issues[0]?.message}`;
    }
    if (photos.length + accepted.length > MAX_EVIDENCE_PHOTOS) {
      problem = `Add at most ${MAX_EVIDENCE_PHOTOS} photos.`;
    }
    onChange([...photos, ...accepted].slice(0, MAX_EVIDENCE_PHOTOS));
    onError(problem);
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-slate-900">Photo evidence (optional)</legend>
      <div className="space-y-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
        <Label htmlFor="evidence-files">Add photos (JPEG, PNG or WebP, up to 10 MB each)</Label>
        <Input
          id="evidence-files"
          type="file"
          multiple
          accept={ALLOWED_IMAGE_MIME_TYPES.join(",")}
          onChange={addFiles}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "evidence-error" : "evidence-hint"}
        />
        <p id="evidence-hint" className="text-xs text-slate-500">
          Only tick consent if the people shown, or their guardians, agreed to donor reports using it.
        </p>
        {error ? (
          <p id="evidence-error" role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </div>
      {photos.length > 0 ? (
        <ul className="space-y-2">
          {photos.map((photo) => (
            <li key={photo.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
              <div className="min-w-0 space-y-1">
                <p className="break-all text-sm font-medium text-slate-900">{photo.file.name}</p>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-indigo-600"
                    checked={photo.consent}
                    onChange={(event) =>
                      onChange(photos.map((p) => (p.key === photo.key ? { ...p, consent: event.target.checked } : p)))
                    }
                  />
                  Consent to use in reports
                </label>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Remove ${photo.file.name}`}
                onClick={() => onChange(photos.filter((p) => p.key !== photo.key))}
              >
                <Trash2 aria-hidden="true" />
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}
