import { useRef, useState } from "react";
import { uploadPhoto } from "@/lib/upload-photo";
import type { PhotoStatus } from "./photo-picker";
import type { FieldPhoto } from "./update-draft";

const reusableForMs = 20 * 60 * 60 * 1000;

export function usePhotoTransfers(onUploaded: (id: string, upload: NonNullable<FieldPhoto["upload"]>) => void) {
  const [status, setStatus] = useState<PhotoStatus>({});
  const active = useRef(new Map<string, Promise<NonNullable<FieldPhoto["upload"]>>>());

  function upload(photo: FieldPhoto): Promise<NonNullable<FieldPhoto["upload"]>> {
    if (photo.upload && Date.now() - photo.upload.uploadedAt < reusableForMs) return Promise.resolve(photo.upload);
    const running = active.current.get(photo.id);
    if (running) return running;

    function setProgress(progress: number) {
      setStatus((previous) => ({ ...previous, [photo.id]: { progress } }));
    }

    setProgress(0);
    const operation = uploadPhoto(photo.file, setProgress).then((blobName) => {
      const result = { blobName, uploadedAt: Date.now() };
      onUploaded(photo.id, result);
      setStatus((previous) => ({ ...previous, [photo.id]: {} }));
      return result;
    }).catch((error: unknown) => {
      setStatus((previous) => ({
        ...previous, [photo.id]: { error: "Check your connection, then retry this photo." },
      }));
      throw error;
    }).finally(() => active.current.delete(photo.id));

    active.current.set(photo.id, operation);
    return operation;
  }

  return { status, upload };
}
