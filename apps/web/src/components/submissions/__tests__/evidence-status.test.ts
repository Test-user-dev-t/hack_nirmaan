import { describe, expect, it } from "vitest";
import { evidenceStatus } from "../evidence-status";

const consented = { consentForReports: true };
const approved = { state: "approved", supersededById: null } as const;

describe("evidence labels", () => {
  it("requires consent and an approval before labelling an item donor-report eligible", () => {
    expect(evidenceStatus(approved, consented)).toBe("eligible");
    expect(evidenceStatus(approved, { consentForReports: false })).toBe("internal");
    expect(evidenceStatus({ ...approved, state: "submitted" }, consented)).toBe("pending");
    expect(evidenceStatus({ ...approved, state: "changes_requested" }, consented)).toBe("excluded");
  });

  it("defers to the report preview when a newer correction may replace an approved photo", () => {
    expect(evidenceStatus({ ...approved, supersededById: "newer-update" }, consented)).toBe("checkPreview");
  });
});
