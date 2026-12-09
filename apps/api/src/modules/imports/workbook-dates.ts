import { z } from "zod";

type DateEdge = "start" | "end";

const months = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

function dateString(year: number, month: number, day: number): string | null {
  const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return year >= 1900 && year <= 2199 && z.iso.date().safeParse(date).success ? date : null;
}

const expandYear = (year: string) => Number(year) + (year.length === 2 ? 2000 : 0);
const monthNumber = (month: string) =>
  months.findIndex((name) => [name, name.slice(0, 3), name === "september" ? "sept" : name].includes(month)) + 1;

export function workbookDay(value: string | number | Date | null, edge: DateEdge, date1904 = false): string | null {
  if (value instanceof Date) {
    return dateString(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < (date1904 ? 0 : 1)) return null;
    const day = Math.floor(value);
    // Excel's 1900 dates include a leap day that did not occur.
    if (!date1904 && day === 60) return null;
    const origin = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, day < 60 ? 31 : 30);
    return workbookDay(new Date(origin + day * 86_400_000), edge);
  }
  if (value === null) return null;
  const text = value.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/(\d)(?:st|nd|rd|th)\b/g, "$1");

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (iso) return dateString(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const indian = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/.exec(text);
  if (indian) return dateString(expandYear(indian[3]!), Number(indian[2]), Number(indian[1]));

  const named = /^(?:(\d{1,2})[\s.-]+)?([a-z]+)\.?[\s,'-]*(\d{4}|\d{2})$/.exec(text);
  if (!named) return null;
  const month = monthNumber(named[2]!);
  if (!month) return null;
  const year = expandYear(named[3]!);
  const day = named[1] ? Number(named[1]) : edge === "start" ? 1 : new Date(Date.UTC(year, month, 0)).getUTCDate();
  return dateString(year, month, day);
}

export function workbookPeriod(text: string): { startDate: string; endDate: string } | null {
  for (const separator of text.matchAll(/\s+to\s+|[-–—]/gi)) {
    const startDate = workbookDay(text.slice(0, separator.index), "start");
    const endDate = workbookDay(text.slice(separator.index + separator[0].length), "end");
    if (startDate && endDate) return { startDate, endDate };
  }
  return null;
}

export function workbookFinancialYear(text: string): { startDate: string; endDate: string } | null {
  const year = /^(?:fy\s*)?(\d{4}|\d{2})(?:\s*[-–/,]\s*(\d{4}|\d{2}))?$/i.exec(text);
  if (!year) return null;
  const first = expandYear(year[1]!);
  const last = year[2] ? expandYear(year[2]) : first + 1;
  const startDate = dateString(first, 4, 1);
  const endDate = dateString(last, 3, 31);
  return last === first + 1 && startDate && endDate ? { startDate, endDate } : null;
}
