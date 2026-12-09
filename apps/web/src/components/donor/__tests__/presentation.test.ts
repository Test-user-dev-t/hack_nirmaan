import type { DonorIndicator } from "@nirman/shared";
import { describe, expect, it } from "vitest";
import { formatDonorMoney, formatIndicator, formatPercent, percentOfTarget, progressWidth } from "../presentation";

const indicator: DonorIndicator = {
  id: "classrooms",
  name: "Digital classrooms commissioned",
  unit: "classrooms",
  aggregation: "CUMULATIVE",
  achieved: "14",
  target: "20",
  planned: "16",
  provenance: { reportedOn: "2026-12-04", verifiedOn: "2026-12-06", photoCount: 2 },
};

describe("donor indicator presentation", () => {
  it("shows each actual as a share of its own target", () => {
    expect(percentOfTarget(indicator)).toBe(70);
    expect(percentOfTarget({ ...indicator, achieved: "0" })).toBe(0);
    expect(percentOfTarget({ ...indicator, target: "0" })).toBeNull();
    expect(percentOfTarget({ ...indicator, target: null })).toBeNull();
  });

  it("excludes an unverified zero from the chart", () => {
    expect(percentOfTarget({
      ...indicator,
      achieved: "0",
      provenance: { reportedOn: null, verifiedOn: null, photoCount: 0 },
    })).toBeNull();
  });

  it("keeps the full percentage when actuals exceed the target", () => {
    const percent = percentOfTarget({ ...indicator, achieved: "25" });
    expect(percent).toBe(125);
    expect(formatPercent(125)).toBe("125%");
    expect(progressWidth(125)).toBe("100%");
  });

  it("groups amounts and indicators in Indian number format", () => {
    expect(formatDonorMoney("5000000.50", "INR")).toBe("₹50,00,000.50");
    expect(formatDonorMoney("25000", "USD")).toBe("USD 25,000");
    expect(formatIndicator("123456.25")).toBe("1,23,456.25");
  });
});
