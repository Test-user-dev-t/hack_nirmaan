import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetSession = vi.fn();

vi.mock("@/modules/auth/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

function answer(response: unknown) {
  mockGetSession.mockResolvedValueOnce({ headers: new Headers(), response });
}

describe("API session resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("has no session for unauthenticated requests", async () => {
    answer(null);
    const { resolveSession } = await import("@/modules/auth/session");
    expect((await resolveSession({})).session).toBeNull();
  });

  it("has no session when the user role is invalid", async () => {
    answer({
      session: { id: "sess-1" },
      user: { id: "user-1", email: "bad@nirman.org", name: "Bad Role", role: "unknown-role" },
    });
    const { resolveSession } = await import("@/modules/auth/session");
    expect((await resolveSession({})).session).toBeNull();
  });

  it("returns the typed session for valid authenticated roles", async () => {
    const user = {
      id: "user-2",
      email: "partnership@nirman.org",
      name: "Partnership Lead",
      role: "partnership",
    };
    answer({ session: { id: "sess-2" }, user });
    const { resolveSession } = await import("@/modules/auth/session");
    expect((await resolveSession({})).session).toEqual({ sessionId: "sess-2", user });
  });
});
