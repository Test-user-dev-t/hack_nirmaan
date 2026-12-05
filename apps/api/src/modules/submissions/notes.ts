const HEADING = "Explanation for lower values:";

/**
 * The schema has no column for the "why is this lower" explanation, so it is kept in the
 * submission's notes, which are append-only like the rest of the record.
 */
export function composeNotes(
  notes: string | null,
  explanations: { label: string; reason: string }[]
): string | null {
  if (explanations.length === 0) return notes;
  const lines = explanations.map((row) => `- ${row.label}: ${row.reason}`);
  return [notes, [HEADING, ...lines].join("\n")].filter(Boolean).join("\n\n");
}

/** The part the person typed, used to prefill a correction. */
export function typedNotes(notes: string | null): string {
  if (!notes) return "";
  const at = notes.lastIndexOf(HEADING);
  return (at === -1 ? notes : notes.slice(0, at)).trim();
}
