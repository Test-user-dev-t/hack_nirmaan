import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {},
}));

describe("proxy header configuration", () => {
  it("trusts X-Forwarded-* headers only when TRUST_PROXY is true", async () => {
    const { shouldTrustProxyHeaders } = await import("@/modules/auth/auth");

    expect(shouldTrustProxyHeaders({})).toBe(false);
    expect(shouldTrustProxyHeaders({ TRUST_PROXY: "false" })).toBe(false);
    expect(shouldTrustProxyHeaders({ TRUST_PROXY: "true" })).toBe(true);
  });
});
