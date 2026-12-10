"use client";

import { useEffect, useMemo, type ChangeEvent } from "react";
import { CheckCircle2, ShieldCheck, Trash2 } from "lucide-react";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_EVIDENCE_PHOTOS, uploadUrlRequestSchema } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PhotoDraft } from "@/lib/submission-form";

interface PhotoFieldsProps {
  photos: PhotoDraft[];
  error: string | undefined;
  onChange: (photos: PhotoDraft[]) => void;
  onError: (message: string) => void;
  /** Upload progress per photo key, 0 to 100, while sending. */
  progress?: Record<string, number>;
}

/** Local preview links for the chosen files, released when the files change. */
function usePreviews(photos: PhotoDraft[]): Map<string, string> {
  const previews = useMemo(() => new Map(photos.map((p) => [p.key, URL.createObjectURL(p.file)])), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  return previews;
}

/** Choose evidence photos and record consent for each one. */
export function PhotoFields({ photos, error, onChange, onError, progress = {} }: PhotoFieldsProps) {
  const previews = usePreviews(photos);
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
        <p id="evidence-hint" className="text-xs text-slate-600">
          Turn on consent only if the people shown, or their guardians, agreed to donor reports using it.
        </p>
        {error ? (
          <Alert id="evidence-error" variant="error" role="alert">
            {error}
          </Alert>
        ) : null}
      </div>
      {photos.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {photos.map((photo) => {
            const percent = progress[photo.key];
            const sending = percent !== undefined && percent < 100;
            return (
              <li key={photo.key} className="motion-fade overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="relative aspect-[4/3] bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previews.get(photo.key)} alt={`Preview of ${photo.file.name}`} className="h-full w-full object-cover" />
                  {photo.consent ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-800 px-2 py-0.5 text-[11px] font-medium text-white">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Report OK
                    </span>
                  ) : null}
                  {percent !== undefined ? (
                    <div className="absolute inset-x-0 bottom-0 bg-slate-900/60 px-3 py-2 text-xs text-white">
                      <div className="flex items-center justify-between">
                        <span>{sending ? "Uploading" : "Uploaded"}</span>
                        <span className="flex items-center gap-1 tabular-nums">
                          {sending ? `${percent}%` : <CheckCircle2 className="h-3.5 w-3.5" aria-label="Done" />}
                        </span>
                      </div>
                      <div
                        className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/25"
                        role="progressbar"
                        aria-label={`Upload of ${photo.file.name}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={percent}
                      >
                        <div className="h-full rounded-full bg-white transition-[width] duration-200" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  ) : null}
                </div>
                <div className="space-y-2 p-3">
                  <p className="truncate text-sm font-medium text-slate-900" title={photo.file.name}>
                    {photo.file.name}
                    <span className="ml-1 font-normal text-slate-500">({(photo.file.size / 1024 / 1024).toFixed(1)} MB)</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700 sm:min-h-0">
                      <input
                        type="checkbox"
                        role="switch"
                        className="peer sr-only"
                        checked={photo.consent}
                        disabled={sending}
                        onChange={(event) =>
                          onChange(photos.map((p) => (p.key === photo.key ? { ...p, consent: event.target.checked } : p)))
                        }
                      />
                      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 peer-checked:bg-blue-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-700 after:absolute after:inset-y-1 after:left-1 after:w-4 after:rounded-full after:bg-white after:content-[''] peer-checked:after:translate-x-5" />
                      Consent to use in reports
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sending}
                      aria-label={`Remove ${photo.file.name}`}
                      onClick={() => onChange(photos.filter((p) => p.key !== photo.key))}
                    >
                      <Trash2 aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </fieldset>
  );
}
