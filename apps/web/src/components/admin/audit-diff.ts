function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sameValue(before: unknown, after: unknown): boolean {
  if (Object.is(before, after)) return true;
  if (Array.isArray(before) && Array.isArray(after)) {
    return before.length === after.length && before.every((value, index) => sameValue(value, after[index]));
  }
  if (isRecord(before) && isRecord(after)) {
    const keys = Object.keys(before);
    return keys.length === Object.keys(after).length &&
      keys.every((key) => Object.hasOwn(after, key) && sameValue(before[key], after[key]));
  }
  return false;
}

export function auditDiff(before: unknown, after: unknown) {
  const from = isRecord(before) ? before : before == null ? {} : { value: before };
  const to = isRecord(after) ? after : after == null ? {} : { value: after };
  const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
  const changed = keys.filter((key) => !sameValue(from[key], to[key]));
  const changedValues = (record: Record<string, unknown>) => Object.fromEntries(
    changed.filter((key) => Object.hasOwn(record, key)).map((key) => [key, record[key]]),
  );
  return { fields: changed, before: changedValues(from), after: changedValues(to) };
}
