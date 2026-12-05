import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getServerSession, requireServerSession } from "../session";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "session=abc" }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

const mockFetch = vi.fn();

function apiAnswers(status: number, body: unknown) {
  mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

const signedOut = { error: { code: "unauthenticated", message: "Authentication required." } };

describe("web session guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    vi.stubEnv("API_URL", "http://api.test:4000/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("redirects unauthenticated users to /login", async () => {
    apiAnswers(401, signedOut);
    await expect(requireServerSession()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("forwards the visitor's cookie to the API", async () => {
    const me = { sessionId: "s", user: { id: "u", email: "a@b.org", name: "A", role: "ops" } };
    apiAnswers(200, me);
    await expect(requireServerSession()).resolves.toEqual(me);
    expect(mockFetch).toHaveBeenCalledWith("http://api.test:4000/api/me", {
      headers: { cookie: "session=abc" },
      cache: "no-store",
    });
  });

  it("does not treat an API failure as signed out", async () => {
    apiAnswers(500, { error: { code: "internal_error", message: "Broken." } });
    await expect(getServerSession()).rejects.toThrow("Broken.");
  });
});
