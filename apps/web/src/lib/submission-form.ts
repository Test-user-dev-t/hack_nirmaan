import {
  createSubmissionSchema,
  type ActivityState,
  type SubmissionFormContext,
  type SubmissionInput,
} from "@nirman/shared";

export interface ValueDraft {
  value: string;
  reason: string;
}

export interface ActivityDraft {
  state: ActivityState | "";
  note: string;
}

export interface PhotoDraft {
  key: string;
  file: File;
  consent: boolean;
  /** Set once the file is in Blob storage, so a retry does not upload it again. */
  blobName?: string;
}

export interface SubmissionDraft {
  periodStart: string;
  periodEnd: string;
  notes: string;
  /** Keyed by valueKey(). */
  values: Record<string, ValueDraft>;
  /** Keyed by activity id. */
  activities: Record<string, ActivityDraft>;
  photos: PhotoDraft[];
}

export const valueKey = (kpiId: string, siteId: string | null) => `${kpiId}|${siteId ?? ""}`;

export function initialDraft(context: SubmissionFormContext): SubmissionDraft {
  const old = context.correcting;
  return {
    periodStart: old?.periodStart ?? "",
    periodEnd: old?.periodEnd ?? "",
    notes: old?.notes ?? "",
    values: Object.fromEntries(
      (old?.values ?? []).map((row) => [valueKey(row.kpiId, row.siteId), { value: row.value, reason: "" }])
    ),
    activities: Object.fromEntries(
      (old?.activities ?? []).map((row) => [row.activityId, { state: row.state, note: row.note ?? "" }])
    ),
    photos: [],
  };
}

/** The request body, plus the form field each list entry came from. Blank entries are left out. */
export function buildPayload(draft: SubmissionDraft, context: SubmissionFormContext) {
  const valueKeys = Object.keys(draft.values).filter((key) => draft.values[key]!.value.trim() !== "");
  const activityIds = Object.keys(draft.activities).filter((id) => {
    const row = draft.activities[id]!;
    return row.state !== "" || row.note.trim() !== "";
  });
  const payload: SubmissionInput = {
    periodStart: draft.periodStart,
    periodEnd: draft.periodEnd,
    notes: draft.notes,
    supersedesId: context.correcting?.id ?? null,
    values: valueKeys.map((key) => {
      const [kpiId = "", siteId = ""] = key.split("|");
      const row = draft.values[key]!;
      return { kpiId, siteId: siteId || null, value: row.value, decreaseReason: row.reason };
    }),
    activities: activityIds.map((activityId) => {
      const row = draft.activities[activityId]!;
      // An empty status is rejected by the schema, which asks the user to choose one.
      return { activityId, state: row.state as ActivityState, note: row.note };
    }),
    evidence: draft.photos.map((photo) => ({
      blobName: photo.blobName ?? `pending/${photo.key}`,
      fileName: photo.file.name,
      contentType: photo.file.type as "image/jpeg",
      sizeBytes: photo.file.size,
      consentForReports: photo.consent,
    })),
  };
  return { payload, valueKeys, activityIds };
}

/** Turn "values.2.value" into a name the form can find: "value:<kpi|site>". */
export function toFieldErrors(
  errors: Record<string, string>,
  valueKeys: string[],
  activityIds: string[]
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [path, message] of Object.entries(errors)) {
    const [list, index, field] = path.split(".");
    if (list === "values" && index !== undefined) {
      const name = field === "decreaseReason" ? "reason" : "value";
      result[`${name}:${valueKeys[Number(index)]}`] ??= message;
    } else if (list === "activities" && index !== undefined) {
      const name = field === "note" ? "note" : "state";
      result[`${name}:${activityIds[Number(index)]}`] ??= message;
    } else if (list === "evidence") {
      result.evidence ??= message;
    } else {
      result[path] ??= message;
    }
  }
  return result;
}

/** Check the draft with the same rules the API uses. Returns field errors, empty when valid. */
export function validateDraft(
  draft: SubmissionDraft,
  context: SubmissionFormContext
): Record<string, string> {
  const { payload, valueKeys, activityIds } = buildPayload(draft, context);
  const result = createSubmissionSchema(context).safeParse(payload);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    errors[issue.path.join(".")] ??= issue.message;
  }
  return toFieldErrors(errors, valueKeys, activityIds);
}
