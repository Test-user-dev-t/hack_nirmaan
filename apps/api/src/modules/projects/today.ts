import { parseDateOnly } from "@nirman/shared";

const DEFAULT_TIME_ZONE = "Asia/Kolkata";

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
