import { describe, expect, it } from "vitest";
import { parseRole, ROLES, signInSchema } from "@/lib/validation";

describe("validation helpers", () => {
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
