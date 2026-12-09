/**
 * Pure helpers for reading Nirmaan's Excel tracker: tidy text, people's names, Indian states, the
 * many date formats the tracker uses, and the month shift. No database and no workbook access here.
 * All dates are UTC midnight (date-only), like the `@db.Date` columns they end up in.
 */

const BLANKS = new Set(["", "-", "--", "na", "n/a", "nil", "none", "?", "#value!", "#n/a", "tbd", "not applicable"]);

/** Collapse whitespace and trim. */
export function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** True for an empty cell or a placeholder such as "-", "NA" or "#VALUE!". */
export function isBlank(text: string): boolean {
  return BLANKS.has(clean(text).toLowerCase());
}

/** Lower-case letters and digits only: the key two spellings of the same thing share. */
export function textKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function titleWord(word: string): string {
  return word.length === 0 ? word : word[0]!.toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Text typed in capitals ("MINDSPACE", "WOMEN IN FIN TECH") becomes title case. Short tokens such as
 * "KGBV", "ZPHS" or "IT" stay as they are, since they are usually acronyms.
 */
export function displayCase(text: string): string {
  const value = clean(text);
  const letters = value.replace(/[^A-Za-z]/g, "");
  if (letters.length < 4 || letters !== letters.toUpperCase()) return value;
  return value
    .split(" ")
    .map((word) => (word.replace(/[^A-Za-z]/g, "").length <= 4 ? word : titleWord(word)))
    .join(" ");
}

/** The best way to show a name that was typed several ways: the most common form not in capitals. */
export function pickDisplay(variants: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const variant of variants) {
    const value = clean(variant);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const mixed = ranked.find(([value]) => value !== value.toUpperCase());
  return displayCase((mixed ?? ranked[0])?.[0] ?? "");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost));
    }
    previous = current;
  }
  return previous[b.length]!;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(" ")
    .filter(Boolean);
}

/**
 * How alike two names are, from 0 to 1. Takes the best of: spelling distance ("Ghanpur" and
 * "Ghanapur"), shared words, and an acronym match ("STP" and "School Transformation Program").
 */
export function similarity(a: string, b: string): number {
  const ka = textKey(a);
  const kb = textKey(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  const spelling = 1 - levenshtein(ka, kb) / Math.max(ka.length, kb.length);
  const wa = new Set(words(a));
  const wb = new Set(words(b));
  const shared = [...wa].filter((w) => wb.has(w)).length;
  const overlap = shared / Math.max(1, Math.min(wa.size, wb.size));
  const acronym = (full: string[], short: string) =>
    full.length >= 2 && full.map((w) => w[0]).join("") === short ? 0.9 : 0;
  const contains = ka.length >= 4 && kb.length >= 4 && (ka.includes(kb) || kb.includes(ka)) ? 0.85 : 0;
  return Math.max(spelling, overlap * 0.95, acronym(words(a), kb), acronym(words(b), ka), contains);
}

/**
 * Two names for the same place: the same words in the same order, where a word of six or more
 * letters may carry one typing slip ("KGBV Ghanpur" and "KGBV Ghanapur"). Short words, acronyms and
 * numbers must match exactly, so "TTWRS" and "TSWRS", "Ghanapur TM" and "Ghanapur EM", or
 * "Charminar 1" and "Charminar 2" stay apart, as do "Asifabad" and "Adilabad" (two letters apart).
 */
export function samePlace(a: string, b: string): boolean {
  const wa = words(a);
  const wb = words(b);
  if (wa.length !== wb.length || wa.length === 0) return false;
  return wa.every((word, i) => {
    const other = wb[i]!;
    if (word === other) return true;
    if (word.length < 6 || other.length < 6 || /\d/.test(word + other)) return false;
    return levenshtein(word, other) <= 1;
  });
}

// ---------------------------------------------------------------- places

const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi", "Jammu and Kashmir", "Ladakh", "Puducherry",
];

const STATE_ALIASES: Record<string, string> = {
  ap: "Andhra Pradesh",
  ncr: "Delhi NCR",
  delhincr: "Delhi NCR",
  pune: "Maharashtra",
  mumbai: "Maharashtra",
  bangalore: "Karnataka",
  bengaluru: "Karnataka",
  hyderabad: "Telangana",
};

/** A state name in its standard spelling ("Telangna" and "TELANGANA" become "Telangana"). */
export function canonicalState(text: string): string | null {
  if (isBlank(text)) return null;
  const key = textKey(text);
  if (STATE_ALIASES[key]) return STATE_ALIASES[key]!;
  let best: { name: string; distance: number } | null = null;
  for (const name of STATES) {
    const distance = levenshtein(key, textKey(name));
    if (!best || distance < best.distance) best = { name, distance };
  }
  // Up to two typing slips ("Maharatsra", "Karnatka"); anything else is kept as written ("5 States").
  return best && best.distance <= 2 ? best.name : displayCase(text);
}

// ---------------------------------------------------------------- people

/** Titles and honorifics, which are not part of a name ("Ramarao Garu" is Ramarao). */
const TITLES = new Set(["dr", "mr", "mrs", "ms", "sri", "shri", "smt", "garu", "ji", "sir", "madam"]);

/** One cell can name several people: "Shashi / Sasidhar", "Nikhil & Saba". Phone numbers are dropped. */
export function splitPeople(text: string): string[] {
  return clean(text)
    .split(/\s*(?:\/|&|,|\+|\band\b)\s*/i)
    .map((part) => clean(part).replace(/[.\s]+$/, ""))
    .filter((part) => !isBlank(part) && !/\d/.test(part) && part.length <= 40 && /[a-z]/i.test(part));
}

/** How to show a person's name: initials spaced out, every word capitalised, honorifics dropped. */
export function personDisplay(name: string): string {
  const parts = clean(name.replace(/\./g, " ")).split(" ");
  const kept = parts.filter((part, i) => i === 0 || !TITLES.has(part.toLowerCase()) || /^dr$/i.test(part));
  return kept.map((part) => (part.length <= 2 ? part.toUpperCase() : titleWord(part))).join(" ");
}

/** Letters only, without titles such as "Dr.": "Dr. Rajesh" and "Rajesh" share a key. */
export function personKey(name: string): string {
  return words(name)
    .filter((word) => !TITLES.has(word))
    .join("");
}

/** The first word of a name, without titles. */
export function firstNameKey(name: string): string {
  return words(name).filter((word) => !TITLES.has(word))[0] ?? "";
}

/**
 * Spelling-insensitive key for Indian names written in Latin letters: drops "h" and doubled
 * letters, so "Sashidhar" and "Sasidhar", or "Yaswanth" and "Yashwanth", match.
 */
export function soundKey(key: string): string {
  return key.replace(/h/g, "").replace(/(.)\1+/g, "$1");
}

/** A login-safe slug: "Dr. Rajesh" becomes "rajesh", "Manohar G" becomes "manohar.g". */
export function emailSlug(name: string): string {
  return (
    words(name)
      .filter((word) => !TITLES.has(word))
      .join(".")
      .replace(/[^a-z0-9.]/g, "") || "person"
  );
}

// ---------------------------------------------------------------- dates

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function utcDate(year: number, month0: number, day: number): Date {
  const last = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month0, Math.min(Math.max(day, 1), last)));
}

export function monthStart(date: Date): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

export function monthEnd(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Move a date by whole months, keeping the day where the month allows (31 Mar + 1 month = 30 Apr). */
export function shiftMonths(date: Date, months: number): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth() + months, date.getUTCDate());
}

export function today(): Date {
  const now = new Date();
  return utcDate(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** First day of the Indian financial year (1 April) that contains a date. */
export function financialYearStart(date: Date): Date {
  const year = date.getUTCMonth() >= 3 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
  return utcDate(year, 3, 1);
}

/**
 * Excel read "Apr-25" (April 2025) as 25 April of the year the file was saved, so a header such as
 * 2025-01-26 really means January 2026. Returns the month it stands for, or null for a real date.
 */
export function decodeMonthCell(value: Date): { year: number; month0: number } | null {
  const day = value.getUTCDate();
  const year = 2000 + day;
  if (day < 20 || Math.abs(value.getUTCFullYear() - year) > 2) return null;
  return { year, month0: value.getUTCMonth() };
}

interface Mention {
  day: number | null;
  month0: number;
  year: number | null;
}

const MENTION = new RegExp(
  String.raw`(?:\b(\d{1,2})\s*)?\b(${MONTHS.join("|")})[a-z]*\.?(?:[\s,\-'’.]*(\d{4}|\d{2})(?!\d))?`,
  "g"
);

/** Every "1st April 2025", "Apr'25", "Mar26" or "December" in a piece of text, in order. */
export function dateMentions(text: string): Mention[] {
  const plain = text.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  const found: Mention[] = [];
  for (const match of plain.matchAll(MENTION)) {
    const month0 = MONTHS.indexOf(match[2]!);
    const day = match[1] ? Number(match[1]) : null;
    const rawYear = match[3];
    const year = rawYear ? (rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear)) : null;
    found.push({ day: day && day <= 31 ? day : null, month0, year });
  }
  return found;
}

export interface ParsedPeriod {
  start: Date | null;
  end: Date | null;
  /** A length such as "12 Months" or "3 years", when no end date is given. */
  months: number | null;
  /** A single month or date with nothing to say whether it starts or ends the period. */
  single: Date | null;
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12 };

/**
 * Read a period as the tracker writes it. Handles ranges ("Nov 25 to Mar 26", "1st April 2025 to
 * 31st March 2026", "April 2025,March,2026", "1st April to 31st March 2026"), financial years
 * ("FY 2024-25", "2025-26", "FY 2024,25", "2023"), and lengths ("12 Months", "3 years").
 */
export function parsePeriod(text: string): ParsedPeriod {
  const value = clean(text);
  const result: ParsedPeriod = { start: null, end: null, months: null, single: null };
  if (isBlank(value)) return result;

  const mentions = dateMentions(value);
  if (mentions.length >= 2) {
    const first = { ...mentions[0]! };
    const last = { ...mentions[mentions.length - 1]! };
    if (last.year === null && first.year !== null) last.year = first.month0 <= last.month0 ? first.year : first.year + 1;
    if (first.year === null && last.year !== null) first.year = first.month0 <= last.month0 ? last.year : last.year - 1;
    if (first.year !== null && last.year !== null) {
      result.start = utcDate(first.year, first.month0, first.day ?? 1);
      result.end = first.day !== null || last.day !== null
        ? utcDate(last.year, last.month0, last.day ?? 31)
        : monthEnd(utcDate(last.year, last.month0, 1));
      return result;
    }
  }
  if (mentions.length === 1 && mentions[0]!.year !== null) {
    const only = mentions[0]!;
    result.single = utcDate(only.year!, only.month0, only.day ?? 1);
    return result;
  }

  const fy = /(?:fy\s*)?\b(20\d{2}|\d{2})\s*[-–,/]\s*(20\d{2}|\d{2})\b/i.exec(value);
  if (fy) {
    const y1 = fy[1]!.length === 2 ? 2000 + Number(fy[1]) : Number(fy[1]);
    const y2 = fy[2]!.length === 2 ? 2000 + Number(fy[2]) : Number(fy[2]);
    if (y2 >= y1 && y2 - y1 <= 5) {
      result.start = utcDate(y1, 3, 1);
      result.end = utcDate(y2, 2, 31);
      return result;
    }
  }
  const year = /(?:fy\s*)?\b(20\d{2})\b/i.exec(value);
  if (year) {
    result.start = utcDate(Number(year[1]), 3, 1);
    result.end = utcDate(Number(year[1]) + 1, 2, 31);
    return result;
  }

  const length = /\b(\d+|one|two|three|four|five|six|twelve)\s*(month|year)s?\b/i.exec(value);
  if (length) {
    const count = NUMBER_WORDS[length[1]!.toLowerCase()] ?? Number(length[1]);
    result.months = length[2]!.toLowerCase().startsWith("year") ? count * 12 : count;
  }
  return result;
}

/** A single date in a cell: a real date, or text such as "1st April 2025" or "7th Jan 2026". */
export function parseDay(value: Date | string | null): Date | null {
  if (value === null) return null;
  if (value instanceof Date) return utcDate(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  const mention = dateMentions(value)[0];
  if (!mention || mention.year === null) return null;
  return utcDate(mention.year, mention.month0, mention.day ?? 1);
}

// ---------------------------------------------------------------- statuses

export type LineItemState = "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";

/** A line item's status as the tracker words it ("Line Item Completed", "RED - Alert - ... Didn't Start"). */
export function lineItemState(primary: string, secondary: string, rag: string): LineItemState {
  for (const raw of [primary, secondary]) {
    const text = clean(raw).toLowerCase();
    if (isBlank(text)) continue;
    if (/didn.?t start|not started|yet to start/.test(text)) return "NOT_STARTED";
    if (/complete|done/.test(text)) return "COMPLETED";
    if (/progress|on track|didn.?t end|ongoing|on going/.test(text)) return "IN_PROGRESS";
  }
  return /complete/i.test(rag) ? "COMPLETED" : "IN_PROGRESS";
}

/**
 * One month's cell for a line item. Status words set the state; anything else is a note about the
 * work that month ("Collecting quotations", "Meeting with villagers"). Placeholders are skipped.
 */
export function monthCell(text: string): { state: LineItemState; note: string | null; explicit: boolean } | null {
  const value = clean(text);
  if (isBlank(value)) return null;
  const lower = value.toLowerCase();
  if (/^(line item )?(completed?|done|yes,? done|yes)$/.test(lower)) return { state: "COMPLETED", note: null, explicit: true };
  if (/^(not started|yet to start|pending)$/.test(lower)) return { state: "NOT_STARTED", note: null, explicit: true };
  if (/^(in progress|ongoing|on going|in-progress)$/.test(lower)) return { state: "IN_PROGRESS", note: null, explicit: true };
  if (/^\d[\d,.]*$/.test(lower)) {
    return { state: "IN_PROGRESS", note: `Figure recorded in the tracker for this month: ${value}`, explicit: false };
  }
  return { state: /completed|done/.test(lower) ? "COMPLETED" : "IN_PROGRESS", note: value.slice(0, 1000), explicit: false };
}

/** Strip an index such as "11. " or "2) " from a line item; keep quantities such as "4- Mini health camps". */
export function lineItemTitle(text: string): string {
  return clean(text)
    .replace(/^\d{1,2}\s*[.)]\s*/, "")
    .slice(0, 200);
}
