/** Up to two initials from a person's name, for avatars. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `from` to `today` (both ISO dates or timestamps), never negative. */
export function daysSince(from: string, today: string): number {
  const start = Date.UTC(...ymd(from));
  const end = Date.UTC(...ymd(today));
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

/** "today", "yesterday" or "5 days ago". */
export function relativeDays(from: string, today: string): string {
  const days = daysSince(from, today);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function ymd(value: string): [number, number, number] {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return [y ?? 1970, (m ?? 1) - 1, d ?? 1];
}
