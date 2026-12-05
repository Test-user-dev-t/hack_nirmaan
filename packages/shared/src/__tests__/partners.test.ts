import { describe, expect, it } from "vitest";
import { grantSchema, partnerSchema } from "..";

describe("partner and grant rules", () => {
  it("accepts a partner without contact details and checks the email", () => {
    expect(partnerSchema.parse({ name: "Sahyog", contactEmail: "" })).toMatchObject({ contactEmail: null });
    expect(partnerSchema.safeParse({ name: "Sahyog", contactEmail: "nope" }).success).toBe(false);
  });

  it("needs a positive amount, a currency code and sensible dates", () => {
    const base = { title: "FY26", totalAmount: "100.00", startDate: "2026-04-01" };
    expect(grantSchema.parse({ ...base, currency: "inr", endDate: "" })).toMatchObject({ currency: "INR", endDate: null });
    expect(grantSchema.safeParse({ ...base, totalAmount: "0" }).success).toBe(false);
    expect(grantSchema.safeParse({ ...base, currency: "RUPEES" }).success).toBe(false);
    expect(grantSchema.safeParse({ ...base, endDate: "2026-03-31" }).success).toBe(false);
  });
});
