/** Date-only helpers. Database DATE columns are read and written as UTC midnight. */

const DEFAULT_TIME_ZONE = "Asia/Kolkata";

export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's calendar date in the organisation's time zone (APP_TIME_ZONE). */
export function today(
  now: Date = new Date(),
  timeZone: string = process.env.APP_TIME_ZONE || DEFAULT_TIME_ZONE
): Date {
  // The en-CA locale formats dates as YYYY-MM-DD.
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parseDateOnly(formatted);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
