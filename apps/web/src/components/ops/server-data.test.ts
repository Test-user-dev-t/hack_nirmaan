import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MeResponse } from "@nirman/shared";
import { ApiRequestError } from "@/lib/api-error";
import { requireServerSession } from "@/lib/session";
import { loadOperationsData, requireOperations } from "./server-data";

vi.mock("@/lib/session", () => ({ requireServerSession: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => { throw new Error(path); }),
}));

const session: MeResponse = {
  user: { id: "user", name: "Operations", email: "ops@example.test", role: "ops" },
  sessionId: "session",
};

beforeEach(() => vi.clearAllMocks());

describe("Operations screens", () => {
  it("allows the Operations user", async () => {
    vi.mocked(requireServerSession).mockResolvedValue(session);
    await expect(requireOperations()).resolves.toEqual(session.user);
  });

  it.each(["admin", "partnership", "field", "donor"] as const)("redirects %s away from Operations screens", async (role) => {
    vi.mocked(requireServerSession).mockResolvedValue({ ...session, user: { ...session.user, role } });
    await expect(requireOperations()).rejects.toThrow("/forbidden");
    expect(redirect).toHaveBeenCalledWith("/forbidden");
  });

  it("preserves an API membership denial", async () => {
    const request = Promise.reject(new ApiRequestError(403, "forbidden", "Outside this project"));
    await expect(loadOperationsData(request, "Could not load project.")).rejects.toThrow("/forbidden");
  });

  it("shows a fallback when the new endpoint is unavailable", async () => {
    const request = Promise.reject(new ApiRequestError(404, "not_found", "Missing"));
    await expect(loadOperationsData(request, "Could not load tasks.")).resolves.toEqual({ problem: "Could not load tasks." });
  });
});
