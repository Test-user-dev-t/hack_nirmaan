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

export const SUBMISSION_STEPS = [
  { number: 1, title: "Period" },
  { number: 2, title: "KPI values" },
  { number: 3, title: "Activities" },
  { number: 4, title: "Notes and photos" },
  { number: 5, title: "Review and send" },
] as const;

export type SubmissionStep = (typeof SUBMISSION_STEPS)[number]["number"];

const STEP_KEY_PREFIXES: Record<SubmissionStep, readonly string[]> = {
  1: ["periodStart", "periodEnd"],
  2: ["value:", "reason:"],
  3: ["state:", "note:", "activities", "values"],
  4: ["notes", "evidence"],
  5: [],
};

/** Validate only the fields owned by a single wizard step. */
export function validateStep(
  step: SubmissionStep,
  draft: SubmissionDraft,
  context: SubmissionFormContext
): Record<string, string> {
  const all = validateDraft(draft, context);
  if (step === 5) return all;
  const prefixes = STEP_KEY_PREFIXES[step];
  const scoped: Record<string, string> = {};
  for (const [key, message] of Object.entries(all)) {
    if (prefixes.some((prefix) => (prefix.endsWith(":") ? key.startsWith(prefix) : key === prefix))) {
      scoped[key] = message;
    }
  }
  return scoped;
}

/** Return the earliest step containing one of the given field errors, or null. */
export function firstErrorStep(errors: Record<string, string>): SubmissionStep | null {
  const keys = Object.keys(errors);
  if (keys.length === 0) return null;
  for (const step of [1, 2, 3, 4] as const) {
    const prefixes = STEP_KEY_PREFIXES[step];
    if (keys.some((key) => prefixes.some((p) => (p.endsWith(":") ? key.startsWith(p) : key === p)))) {
      return step;
    }
  }
  return null;
}

/** Difference between the typed value and the last approved baseline, if both are finite numbers. */
export function formatBaselineDelta(
  rawValue: string,
  baseline: string | null
): { delta: number; label: string } | null {
  if (baseline === null || rawValue.trim() === "") return null;
  const typed = Number(rawValue.trim());
  const base = Number(baseline);
  if (!Number.isFinite(typed) || !Number.isFinite(base)) return null;
  const delta = Number((typed - base).toFixed(4));
  if (delta > 0) return { delta, label: `+${delta} since last approved` };
  if (delta < 0) return { delta, label: `${delta} since last approved` };
  return { delta: 0, label: "0 since last approved" };
}

export type StoredSubmissionDraft = Omit<SubmissionDraft, "photos">;

/** LocalStorage key scoped to project (and corrected submission when applicable). */
export function draftStorageKey(projectId: string, correctingId?: string | null): string {
  return correctingId ? `nirman:submission-draft:${projectId}:${correctingId}` : `nirman:submission-draft:${projectId}`;
}

/** Serialize draft values and notes without File objects. */
export function serializeDraft(draft: SubmissionDraft): string {
  const data: StoredSubmissionDraft = {
    periodStart: draft.periodStart,
    periodEnd: draft.periodEnd,
    notes: draft.notes,
    values: draft.values,
    activities: draft.activities,
  };
  return JSON.stringify(data);
}

/** Parse a stored draft safely, discarding malformed data or photos. */
export function parseStoredDraft(raw: string | null): StoredSubmissionDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSubmissionDraft> | null;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      periodStart: typeof parsed.periodStart === "string" ? parsed.periodStart : "",
      periodEnd: typeof parsed.periodEnd === "string" ? parsed.periodEnd : "",
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
      values: parsed.values && typeof parsed.values === "object" ? parsed.values : {},
      activities: parsed.activities && typeof parsed.activities === "object" ? parsed.activities : {},
    };
  } catch {
    return null;
  }
}

/** True when the draft differs from the fresh initial state for this context. */
export function hasDraftContent(draft: SubmissionDraft, context: SubmissionFormContext): boolean {
  const base = initialDraft(context);
  return (
    draft.periodStart !== base.periodStart ||
    draft.periodEnd !== base.periodEnd ||
    draft.notes !== base.notes ||
    Object.keys(draft.values).some((k) => {
      const a = draft.values[k];
      const b = base.values[k];
      return (a?.value ?? "") !== (b?.value ?? "") || (a?.reason ?? "") !== (b?.reason ?? "");
    }) ||
    Object.keys(draft.activities).some((k) => {
      const a = draft.activities[k];
      const b = base.activities[k];
      return (a?.state ?? "") !== (b?.state ?? "") || (a?.note ?? "") !== (b?.note ?? "");
    })
  );
}
