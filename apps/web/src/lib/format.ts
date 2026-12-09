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

const inrFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** Format decimal money values with Indian lakh/crore grouping (e.g. "₹50,00,000"). */
export function formatInr(value: string | number, currency = "INR"): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${symbol}${inrFormatter.format(num)}`;
}

/** Format numbers cleanly using Indian digit grouping. */
export function formatCount(value: string | number): string {
  const num = Number(value);
  return Number.isFinite(num) ? inrFormatter.format(num) : String(value);
}
