import { z } from "zod";

export function financialYearLabel(startYear: number): string {
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

/** The first calendar year of the April–March period containing a date-only value. */
export function financialYearStart(date: string): number {
  return Number(date.slice(0, 4)) - (date.slice(5, 7) < "04" ? 1 : 0);
}

export const utilisationCertificateQuerySchema = z.strictObject({
  fy: z.string().regex(/^[1-9][0-9]{3}-[0-9]{2}$/, "Enter a financial year such as 2025-26.")
    .refine((fy) => fy === financialYearLabel(Number(fy.slice(0, 4))) && !fy.startsWith("9999-"),
      "The financial year must span two consecutive years."),
  format: z.enum(["pdf", "xlsx"], "Choose PDF or Excel."),
});
