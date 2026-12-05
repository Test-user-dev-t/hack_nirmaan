import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

const mockGetSession = vi.fn();

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("@/modules/auth/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

describe("server session guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated users to /login", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    const { requireServerSession } = await import("@/modules/auth/session");

    await expect(requireServerSession()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });

  it("returns null and redirects when user role is invalid", async () => {
    mockGetSession.mockResolvedValueOnce({
      session: { id: "sess-1" },
      user: {
        id: "user-1",
        email: "bad@nirman.org",
        name: "Bad Role",
        role: "unknown-role",
      },
    });
    const { requireServerSession } = await import("@/modules/auth/session");

    await expect(requireServerSession()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("returns the typed session for valid authenticated roles", async () => {
    mockGetSession.mockResolvedValueOnce({
      session: { id: "sess-2" },
      user: {
        id: "user-2",
        email: "partnership@nirman.org",
        name: "Partnership Lead",
        role: "partnership",
      },
    });
    const { requireServerSession } = await import("@/modules/auth/session");

    const session = await requireServerSession();
    expect(session).toEqual({
      sessionId: "sess-2",
      user: {
        id: "user-2",
        email: "partnership@nirman.org",
        name: "Partnership Lead",
        role: "partnership",
      },
    });
  });
});
