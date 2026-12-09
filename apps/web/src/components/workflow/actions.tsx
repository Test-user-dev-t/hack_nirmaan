"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ALLOWED_IMAGE_MIME_TYPES, uploadUrlRequestSchema, type PhotoRecord } from "@nirman/shared";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/api-client";
import { uploadPhoto } from "@/lib/upload-photo";
import { actionError } from "./load";

export function WorkflowForm({ onSave, children, label, success, reset = false, refreshAfterSave = true }: {
  onSave: (input: FormData) => Promise<unknown>;
  children?: ReactNode;
  label: string;
  success?: string;
  reset?: boolean;
  refreshAfterSave?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await onSave(data);
      if (reset) form.reset();
      setSaved(true);
      if (refreshAfterSave) router.refresh();
    } catch (failure) {
      setError(actionError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="min-w-0 space-y-3">
      {children ? <fieldset disabled={pending} className="min-w-0 space-y-3">{children}</fieldset> : null}
      <Button type="submit" loading={pending} disabled={saved && !reset} className="h-auto min-h-10 whitespace-normal bg-nirmaan-blue text-white hover:bg-nirmaan-blue/90">
        {label}
      </Button>
      {error ? <Alert variant="error" role="alert">{error}</Alert> : null}
      {saved && success ? <p role="status" className="text-sm">{success}</p> : null}
    </form>
  );
}

export function dateTimeValue(value: FormDataEntryValue | null): string {
  const date = new Date(typeof value === "string" ? value : "");
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function AttachmentField({ id, label, multiple, required }: {
  id: string;
  label: string;
  multiple?: boolean;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} type="file" multiple={multiple} required={required}
        accept={ALLOWED_IMAGE_MIME_TYPES.join(",")} aria-describedby={id + "-hint"} className="min-w-0" />
      <p id={id + "-hint"} className="text-sm">JPEG, PNG or WebP, up to 10 MB per file.</p>
    </div>
  );
}

export async function uploadAttachments(form: FormData, name: string, max: number): Promise<string[]> {
  const files = form.getAll(name).filter((entry): entry is File => typeof entry !== "string" && Boolean(entry.name));
  if (files.length > max) throw new Error(`Choose at most ${max} files.`);
  const attachments = files.map((file) => {
    const metadata = uploadUrlRequestSchema.safeParse({ fileName: file.name, contentType: file.type, sizeBytes: file.size });
    if (!metadata.success) throw new Error(metadata.error.issues[0]?.message);
    return { file, metadata: metadata.data };
  });
  const keys: string[] = [];
  for (const { file, metadata } of attachments) {
    const blobName = await uploadPhoto(file);
    const { photo } = await apiPost<{ photo: PhotoRecord }>("/api/storage/confirm", { ...metadata, blobName });
    keys.push(photo.blobName);
  }
  return keys;
}

export function AttachmentLink({ blobKey, readPath = "/api/storage/read-url" }: { blobKey: string; readPath?: string }) {
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Existing uploads prepend a UUID to the file name.
  const label = blobKey.split("/").at(-1)?.replace(/^[\da-f-]{36}-/i, "") || "Attachment";

  async function getLink() {
    setPending(true);
    setError("");
    try {
      const query = new URLSearchParams({ blobName: blobKey });
      const { readUrl } = await apiGet<{ readUrl: string }>(`${readPath}?${query}`);
      setUrl(readUrl);
    } catch (failure) {
      setError(actionError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-w-0 space-y-1">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="break-all underline" onClick={() => setUrl("")}>Open {label} (new tab)</a>
      ) : (
        <Button type="button" variant="link" loading={pending} className="min-h-10 whitespace-normal break-all text-left" onClick={getLink}>Get link for {label}</Button>
      )}
      {error ? <p role="alert" className="text-sm">{error}</p> : null}
    </div>
  );
}
