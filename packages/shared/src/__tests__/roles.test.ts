import { describe, expect, it } from "vitest";
import { parseRole, ROLES, signInSchema } from "../roles";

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

  it("caps the length of sign-in credentials", () => {
    // An uncapped password is hashed before it can be rejected, so the length has to be bounded
    // before it reaches the hash. 128 matches the cap on createPersonSchema.
    expect(
      signInSchema.safeParse({ email: "ops@nirman.org", password: "a".repeat(128) }).success
    ).toBe(true);
    expect(
      signInSchema.safeParse({ email: "ops@nirman.org", password: "a".repeat(129) }).success
    ).toBe(false);
    expect(
      signInSchema.safeParse({ email: `${"a".repeat(250)}@nirman.org`, password: "Password123!" })
        .success
    ).toBe(false);
  });
});
