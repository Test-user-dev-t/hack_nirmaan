/** Date-only helpers. Database DATE columns are read and written as UTC midnight. */

export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Accepts a Date, a "YYYY-MM-DD" date or an ISO timestamp. */
export function formatDate(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
