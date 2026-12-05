import { describe, expect, it } from "vitest";
import { createSubmissionSchema, isLowerValue } from "../submissions";

const schema = createSubmissionSchema({
  today: "2026-12-05",
  baselines: [{ kpiId: "k", siteId: "s", value: "10" }],
});

const input = {
  periodStart: "2026-12-01",
  periodEnd: "2026-12-05",
  values: [{ kpiId: "k", siteId: "s", value: "9" }],
  activities: [],
  evidence: [],
};

describe("submission rules", () => {
  it("compares decimals exactly", () => {
    expect(isLowerValue("99999999999999.9998", "99999999999999.9999")).toBe(true);
    expect(isLowerValue("10.0", "10")).toBe(false);
    expect(isLowerValue("abc", "10")).toBe(false);
  });

  it("asks for an explanation only for the site whose value went down", () => {
    expect(schema.safeParse(input).error?.issues[0]?.path).toEqual(["values", 0, "decreaseReason"]);
    const other = { ...input, values: [{ kpiId: "k", siteId: "t", value: "1" }] };
    expect(schema.safeParse(other).success).toBe(true);
  });

  it("allows today as the period end but not tomorrow", () => {
    const ok = { ...input, values: [{ kpiId: "k", siteId: "s", value: "11" }] };
    expect(schema.safeParse(ok).success).toBe(true);
    expect(schema.safeParse({ ...ok, periodEnd: "2026-12-06" }).success).toBe(false);
  });

  it("leaves consent unchecked unless given", () => {
    const photo = { blobName: "uploads/u/a.png", fileName: "a.png", contentType: "image/png", sizeBytes: 1 };
    const parsed = schema.parse({ ...input, values: [{ kpiId: "k", siteId: "s", value: "11" }], evidence: [photo] });
    expect(parsed.evidence[0]?.consentForReports).toBe(false);
  });
});
