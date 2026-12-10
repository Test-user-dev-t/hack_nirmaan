import {
  fieldSubmissionSchema,
  type FieldOutcome,
  type FieldSubmissionInput,
  type FieldToday,
  type FieldUpdate,
  type ImageMimeType,
} from "@nirman/shared";

export const updateSteps = ["People reached", "Activities", "Notes and spending", "Photos", "Review update"] as const;

export interface FieldPhoto {
  id: string;
  file: File;
  contentType: ImageMimeType;
  consentForReports: boolean;
  upload?: { blobName: string; uploadedAt: number };
}

export interface UpdateDraft {
  clientId: string;
  correction?: { id: string; periodLabel: string; reviewerComment: string | null };
  step: number;
  periodStart: string;
  periodEnd: string;
  activities: Record<string, { outcome: FieldOutcome; note: string }>;
  values: Record<string, string>;
  decreaseReasons: Record<string, string>;
  expenses: { amount: string; category: string; note: string }[];
  notes: string;
  photos: FieldPhoto[];
  capturedAt?: string;
  prepared?: boolean;
}

export function newClientId(): string {
  return `fld_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

export function newUpdateDraft(today: FieldToday, correction?: FieldUpdate): UpdateDraft {
  const month = today.due ?? today.months[0];
  return {
    clientId: newClientId(),
    ...(correction ? {
      correction: { id: correction.id, periodLabel: correction.periodLabel, reviewerComment: correction.reviewerComment },
    } : {}),
    step: 0,
    periodStart: correction?.periodStart ?? month?.start ?? "",
    periodEnd: correction?.periodEnd ?? month?.end ?? "",
    activities: Object.fromEntries((correction?.activities ?? []).filter((row) =>
      today.activities.some((activity) => activity.id === row.activityId)).map((row) => [
      row.activityId, { outcome: row.outcome, note: row.note ?? "" },
    ])),
    values: Object.fromEntries((correction?.values ?? []).map((row) => [row.kpiId, row.value])),
    decreaseReasons: {},
    expenses: correction?.expenses ?? [],
    notes: correction?.notes ?? "",
    photos: [],
  };
}

export function photoMetadata(photo: FieldPhoto, blobName: string) {
  return {
    blobName,
    fileName: photo.file.name,
    contentType: photo.contentType,
    sizeBytes: photo.file.size,
    consentForReports: photo.consentForReports,
  };
}

export function updatePayload(draft: UpdateDraft, siteId: string): FieldSubmissionInput {
  return {
    siteId,
    clientId: draft.clientId,
    capturedAt: draft.capturedAt,
    periodStart: draft.periodStart,
    periodEnd: draft.periodEnd,
    activities: Object.entries(draft.activities).map(([activityId, row]) => ({ activityId, ...row })),
    values: Object.entries(draft.values).flatMap(([kpiId, value]) =>
      value.trim() ? [{ kpiId, value, decreaseReason: draft.decreaseReasons[kpiId] }] : []
    ),
    expenses: draft.expenses,
    notes: draft.notes,
    evidence: draft.photos.flatMap((photo) => photo.upload ? [photoMetadata(photo, photo.upload.blobName)] : []),
  };
}

const fieldSteps: Record<string, number> = {
  periodStart: 0, periodEnd: 0, values: 0, activities: 1, expenses: 2, notes: 2, evidence: 3,
};

export function updateIssue(draft: UpdateDraft, today: FieldToday, throughStep: number) {
  const payload = updatePayload(draft, today.site.id);
  const result = fieldSubmissionSchema(today).safeParse(payload);
  if (result.success) return null;
  const issue = result.error.issues
    .map((item) => ({ message: item.message, step: fieldSteps[String(item.path[0])] ?? 4 }))
    .sort((a, b) => a.step - b.step)
    .find((item) => item.step <= throughStep);
  return issue ?? null;
}
