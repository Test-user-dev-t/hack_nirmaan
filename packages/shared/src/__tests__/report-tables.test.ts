import { describe, expect, it } from "vitest";
import { formatAmount, reportPeriodSchema } from "..";

describe("report helpers", () => {
  it("groups digits Indian style without rounding", () => {
    expect(formatAmount("1234567.50")).toBe("12,34,567.50");
    expect(formatAmount("999")).toBe("999");
    expect(formatAmount("-100000.0001")).toBe("-1,00,000.0001");
  });

  it("needs an end on or after the start", () => {
    expect(reportPeriodSchema.safeParse({ periodStart: "2026-05-01", periodEnd: "2026-04-30" }).success).toBe(false);
    expect(reportPeriodSchema.safeParse({ periodStart: "2026-05-01", periodEnd: "2026-05-01" }).success).toBe(true);
  });
});
