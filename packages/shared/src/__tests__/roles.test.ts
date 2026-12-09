import { describe, expect, it } from "vitest";
import { parseRole, ROLES, signInSchema } from "../roles";
import { EXPENSE_ROLES, MANAGER_ROLES, RECEIPT_ROLES, REPORT_ROLES, REVIEWER_ROLES, SUBMITTER_ROLES } from "../permissions";

describe("validation helpers", () => {
  it("keeps admin outside day-to-day operations", () => {
    for (const roles of [MANAGER_ROLES, SUBMITTER_ROLES, REVIEWER_ROLES, REPORT_ROLES, RECEIPT_ROLES, EXPENSE_ROLES]) {
      expect(roles).not.toContain("admin");
    }
  });

  it("keeps field agents focused on field submissions", () => {
    expect(SUBMITTER_ROLES).toContain("field");
    expect(MANAGER_ROLES).not.toContain("field");
    expect(REVIEWER_ROLES).not.toContain("field");
    expect(REPORT_ROLES).not.toContain("field");
    expect(RECEIPT_ROLES).not.toContain("field");
    expect(EXPENSE_ROLES).not.toContain("field");
  });

  it("recognizes valid roles and rejects unknown roles", () => {
    for (const role of ROLES) {
      expect(parseRole(role)).toBe(role);
    }
    expect(parseRole("superadmin")).toBeNull();
    expect(parseRole("")).toBeNull();
    expect(parseRole(null)).toBeNull();
    expect(parseRole(42)).toBeNull();
  });

  it("validates sign-in credentials with Zod", () => {
    const valid = signInSchema.safeParse({
      email: "  ops@nirman.org ",
      password: "Password123!",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("ops@nirman.org");
    }

    const badEmail = signInSchema.safeParse({
      email: "not-an-email",
      password: "Password123!",
    });
    expect(badEmail.success).toBe(false);

    const shortPassword = signInSchema.safeParse({
      email: "ops@nirman.org",
      password: "short",
    });
    expect(shortPassword.success).toBe(false);
  });
});
