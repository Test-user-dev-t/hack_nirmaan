import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { FieldToday, FieldUpdate } from "@nirman/shared";
import { apiPost } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { toast } from "@/components/ui/toast";
import { readDraft, writeDraft } from "./draft-store";
import { newUpdateDraft, updatePayload, type UpdateDraft } from "./update-draft";
import { usePhotoTransfers } from "./use-photo-transfers";

export function useUpdateDraft(ownerId: string, today: FieldToday, onSent: () => void) {
  const key = `${ownerId}:${today.site.id}`;
  const current = useRef<UpdateDraft | null>(null);
  const sending = useRef(false);
  const [draft, setDraft] = useState<UpdateDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  function save(next: UpdateDraft | null) {
    current.current = next;
    setDraft(next);
    setSaving(true);
    return writeDraft(key, next).then(() => {
      setStorageError(false);
      return true;
    }, () => {
      setStorageError(true);
      return false;
    }).finally(() => {
      if (current.current === next) setSaving(false);
    });
  }

  const photos = usePhotoTransfers((id, upload) => {
    const edited = current.current;
    if (!edited?.photos.some((photo) => photo.id === id)) return;
    void save({ ...edited, photos: edited.photos.map((photo) => photo.id === id ? { ...photo, upload } : photo) });
  });

  async function replay(next: UpdateDraft) {
    let prepared = next;
    if (!prepared.prepared) {
      const allPhotos = [];
      for (const photo of next.photos) {
        const upload = await photos.upload(photo);
        allPhotos.push({ ...photo, upload });
      }
      prepared = { ...next, photos: allPhotos, prepared: true };
      await save(prepared);
    }
    const payload = updatePayload(prepared, today.site.id);
    const url = next.correction ? `/api/field/submissions/${next.correction.id}/correct` : "/api/field/submissions";
    await apiPost(url, { ...payload, draftOwnerId: ownerId });
  }

  async function send(next: UpdateDraft, persist: boolean) {
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setSendError(null);
    try {
      const saved = persist ? await save(next) : true;
      if (!navigator.onLine) {
        if (!saved) {
          setSendError("This phone could not save the update. Keep this page open and send when you’re online.");
          current.current = { ...next, capturedAt: undefined };
          setDraft(current.current);
        }
        return;
      }
      await replay(next);
      await save(null);
      toast.success(next.correction ? "Corrected update sent." : "Update sent for review.");
      onSent();
    } catch (error) {
      if (error instanceof ApiRequestError && error.status < 500 && error.status !== 429) {
        setSendError(error.status === 401 || error.status === 403
          ? "You can’t send this update from this account. Sign in again or contact your operations manager."
          : Object.values(error.fieldErrors)[0] ?? error.message);
        if (error.status === 400 || error.status === 409) {
          const edited = current.current ?? next;
          const failedPhoto = Object.keys(error.fieldErrors).find((field) => /^evidence\.\d+$/.test(field));
          const failedIndex = failedPhoto ? Number(failedPhoto.split(".")[1]) : -1;
          const items = edited.photos.map((photo, index) => index === failedIndex ? { ...photo, upload: undefined } : photo);
          void save({ ...edited, photos: items, capturedAt: undefined, prepared: false, step: failedPhoto ? 3 : 4 });
        }
      } else if (navigator.onLine) {
        setSendError("Sending was interrupted. Retry when your connection is steady.");
      }
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  }

  const reconnect = useEffectEvent(() => {
    const connected = navigator.onLine;
    setOnline(connected);
    const pending = current.current;
    if (connected && pending?.capturedAt) void send(pending, false);
  });

  useEffect(() => {
    let active = true;
    readDraft(key).then((saved) => {
      if (!active) return;
      current.current = saved ?? null;
      setDraft(current.current);
    }, () => { if (active) setStorageError(true); }).finally(() => {
      if (!active) return;
      setReady(true);
      reconnect();
    });
    function connectionChanged() { reconnect(); }
    window.addEventListener("online", connectionChanged);
    window.addEventListener("offline", connectionChanged);
    return () => {
      active = false;
      window.removeEventListener("online", connectionChanged);
      window.removeEventListener("offline", connectionChanged);
    };
  }, [key]);

  return {
    draft, ready, online, saving, submitting, storageError, sendError, photos,
    open(correction?: FieldUpdate) {
      if (!current.current) void save(newUpdateDraft(today, correction));
    },
    edit(change: Partial<UpdateDraft>) {
      if (!current.current || current.current.capturedAt) return;
      setSendError(null);
      void save({ ...current.current, ...change });
    },
    discard() {
      if (current.current?.capturedAt) return;
      setSendError(null);
      void save(null);
    },
    send() {
      if (!current.current) return;
      const pending = current.current;
      void send(pending.capturedAt ? pending : { ...pending, capturedAt: new Date().toISOString() }, !pending.capturedAt);
    },
  };
}

export type FieldDraftController = ReturnType<typeof useUpdateDraft>;
