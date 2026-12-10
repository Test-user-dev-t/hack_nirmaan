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

/** Whole days from today until the date: negative once it has passed. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.UTC(...ymd(date)) - Date.UTC(...ymd(today))) / DAY_MS);
}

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

const INDIAN_NUMBER = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** A whole number with Indian digit grouping: 1,23,45,678. Latin digits always. */
export function formatCount(value: number): string {
  return INDIAN_NUMBER.format(Math.round(value));
}

/**
 * A short Indian-style figure for headlines: "1.2 lakh", "3.4 crore", "48,000". The browser's own
 * compact format prints "million" for some Indian languages, so this is done by hand.
 */
export function formatIndianShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const trim = (n: number) => n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "");
  if (abs >= 1e7) return `${sign}${trim(abs / 1e7)} crore`;
  if (abs >= 1e5) return `${sign}${trim(abs / 1e5)} lakh`;
  return `${sign}${formatCount(abs)}`;
}

/** "Wednesday, 9 December 2026", in India time. */
export function formatLongDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(`${value.slice(0, 10)}T00:00:00Z`) : value;
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

/** "Good morning", "Good afternoon" or "Good evening", by the time in India. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** A percentage with no more precision than people can use: "84%", "0.4%" becomes "<1%". */
export function formatPercent(value: number): string {
  if (value > 0 && value < 1) return "<1%";
  return `${Math.round(value)}%`;
}
