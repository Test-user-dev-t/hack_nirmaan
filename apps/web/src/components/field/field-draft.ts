import { z } from "zod";
import {
  FIELD_OUTCOMES, clientIdSchema, confirmUploadSchema,
  type FieldSubmissionInput, type FieldToday, type FieldUpdate,
} from "@nirman/shared";

const periodSchema = z.object({ start: z.iso.date(), end: z.iso.date(), label: z.string() });
const evidenceSchema = confirmUploadSchema.extend({ consentForReports: z.boolean() });

const draftSchema = z.object({
  clientId: clientIdSchema,
  capturedAt: z.iso.datetime(),
  period: periodSchema,
  activities: z.array(z.object({
    activityId: z.string(),
    outcome: z.enum(FIELD_OUTCOMES),
    note: z.string().nullish(),
  })),
  values: z.array(z.object({ kpiId: z.string(), value: z.string(), decreaseReason: z.string().nullish() })),
  expenses: z.array(z.object({ amount: z.string(), category: z.string(), note: z.string().nullish() })),
  notes: z.string(),
  preparedEvidence: z.array(evidenceSchema).optional(),
});

const savedDraftSchema = z.object({ draft: draftSchema, photoKey: z.string().optional() });
const photosSchema = z.array(z.object({ id: z.string(), file: z.file(), consentForReports: z.boolean() }));

export type FieldDraft = z.infer<typeof draftSchema>;
export type DraftPhoto = z.infer<typeof photosSchema>[number];
export type DraftEvidence = z.infer<typeof evidenceSchema>;

export function newFieldId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createDraft(site: FieldToday, clientId: string, capturedAt: string, correction?: FieldUpdate): FieldDraft | null {
  const period = correction
    ? { start: correction.periodStart, end: correction.periodEnd, label: correction.periodLabel }
    : site.due ?? site.months[0];
  if (!period) return null;
  return {
    clientId, capturedAt, period,
    activities: correction?.activities ?? [],
    values: correction?.values ?? [],
    expenses: correction?.expenses ?? [],
    notes: correction?.notes ?? "",
  };
}

export function draftBody(draft: FieldDraft, siteId: string, evidence: DraftEvidence[]): FieldSubmissionInput {
  return {
    siteId,
    periodStart: draft.period.start,
    periodEnd: draft.period.end,
    clientId: draft.clientId,
    capturedAt: draft.capturedAt,
    activities: draft.activities,
    values: draft.values.filter((row) => row.value.trim() !== ""),
    expenses: draft.expenses,
    notes: draft.notes,
    evidence,
  };
}

export function changeKpiValue(value: string, amount: -1 | 1, previous: string | null) {
  const current = value.trim() || previous || "0";
  if (!/^\d{1,12}(?:\.\d{1,4})?$/.test(current)) return value;
  const [whole, fraction = ""] = current.split(".");
  const next = BigInt(whole) + BigInt(amount);
  if (next < 0n) return "0";
  if (next > 999_999_999_999n) return value;
  return fraction ? `${next}.${fraction}` : String(next);
}

export function fieldDraftKey(userId: string, siteId: string, correctionId?: string) {
  return `impacthub-field:v1:${JSON.stringify([userId, siteId, correctionId ?? null])}`;
}

async function photoStorage<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("impacthub-field-drafts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("photos");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("photos", mode);
      const request = operation(transaction.objectStore("photos"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function readSavedDraft(key: string) {
  const json = localStorage.getItem(key);
  return json ? savedDraftSchema.parse(JSON.parse(json)) : null;
}

async function deletePhotos(key: string | undefined) {
  if (key) await photoStorage("readwrite", (store) => store.delete(key)).catch(() => undefined);
}

export async function restoreDraft(key: string) {
  const saved = readSavedDraft(key);
  if (!saved) return null;
  const { draft, photoKey } = saved;
  if (!photoKey) return { draft, photos: [], missingPhotos: false };

  const stored: unknown = await photoStorage("readonly", (store) => store.get(photoKey)).catch(() => undefined);
  const photos = photosSchema.safeParse(stored);
  return { draft, photos: photos.success ? photos.data : [], missingPhotos: !photos.success };
}

export async function saveDraft(key: string, draft: FieldDraft, photos: DraftPhoto[]) {
  // Commit the new photo batch first. Keep the prior draft intact if either write fails.
  const photoKey = photos.length ? newFieldId() : undefined;
  if (photoKey) await photoStorage("readwrite", (store) => store.put(photos, photoKey));
  const previous = (() => {
    try { return readSavedDraft(key); } catch { return null; }
  })();
  try {
    localStorage.setItem(key, JSON.stringify({ draft, photoKey }));
  } catch (error) {
    await deletePhotos(photoKey);
    throw error;
  }
  await deletePhotos(previous?.photoKey);
}

export async function clearDraft(key: string, clientId: string) {
  const saved = readSavedDraft(key);
  if (saved?.draft.clientId !== clientId) return;
  localStorage.removeItem(key);
  await deletePhotos(saved.photoKey);
}
