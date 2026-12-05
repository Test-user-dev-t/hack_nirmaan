import { afterEach, describe, expect, it, vi } from "vitest";
import { assertSeedAllowed } from "@/modules/auth/seed-guard";

const mockFindFirst = vi.fn().mockResolvedValue(null);

vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ id: "next-cookies" }),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
      findUnique: (...args: unknown[]) => mockFindFirst(...args),
    },
  },
}));

describe("auth security and environment guards", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("rejects public sign-up requests on /api/auth/sign-up/email", async () => {
    const { createAuth } = await import("@/modules/auth/auth");
    const auth = createAuth({
      BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
      BETTER_AUTH_URL: "http://localhost:3000",
      TRUST_PROXY: "false",
    });

    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Intruder",
          email: "intruder@example.com",
          password: "Password123!",
        }),
      })
    );

    expect(response.ok).toBe(false);
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("honors X-Forwarded-* headers for HTTPS detection only when TRUST_PROXY is true", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "");
    const { createAuth, shouldTrustProxyHeaders } = await import(
      "@/modules/auth/auth"
    );

    expect(shouldTrustProxyHeaders({})).toBe(false);
    expect(shouldTrustProxyHeaders({ TRUST_PROXY: "false" })).toBe(false);
    expect(shouldTrustProxyHeaders({ TRUST_PROXY: "true" })).toBe(true);

    const makeForwardedCallback = () =>
      new Request("http://internal:3000/api/auth/callback/check?error=denied", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-proto": "https",
          "x-forwarded-host": "csr.nirman.org",
        },
        body: JSON.stringify({}),
      });

    const untrustedAuth = createAuth({
      BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
      TRUST_PROXY: "false",
    });
    const untrustedResponse = await untrustedAuth.handler(
      makeForwardedCallback()
    );
    expect(untrustedResponse.status).toBe(302);
    expect(untrustedResponse.headers.get("location")).toMatch(
      /^http:\/\/internal:3000\/api\/auth\/callback\/check/
    );

    const trustedAuth = createAuth({
      BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
      TRUST_PROXY: "true",
    });
    const trustedResponse = await trustedAuth.handler(makeForwardedCallback());
    expect(trustedResponse.status).toBe(302);
    expect(trustedResponse.headers.get("location")).toMatch(
      /^https:\/\/csr\.nirman\.org\/api\/auth\/callback\/check/
    );
  });

  it("refuses to run seed script in production", () => {
    expect(() => assertSeedAllowed("production")).toThrowError(
      "Refusing to run prisma/seed.ts when NODE_ENV is production."
    );
    expect(() => assertSeedAllowed("development")).not.toThrow();
    expect(() => assertSeedAllowed("test")).not.toThrow();
  });
});
