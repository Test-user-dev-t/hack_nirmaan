import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { donorGet } from "../api";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => { throw new Error(path); }),
}));
vi.mock("@/lib/api-server", () => ({ apiGet: vi.fn() }));

const projectPath = "/api/donor/projects/seed-project-nir-2026-01";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("donor API access states", () => {
  it("passes through the authorised response from the server client", async () => {
    const data = { reports: [] };
    vi.mocked(apiGet).mockResolvedValueOnce(data);
    await expect(donorGet("/api/donor/reports")).resolves.toBe(data);
    expect(apiGet).toHaveBeenCalledWith("/api/donor/reports");
  });

  it("routes a user outside the funded project to the forbidden screen", async () => {
    vi.mocked(apiGet).mockRejectedValueOnce(new ApiRequestError(403, "forbidden", "Access refused"));
    await expect(donorGet(projectPath)).rejects.toThrow("/forbidden");
    expect(redirect).toHaveBeenCalledWith("/forbidden");
  });

  it("returns an expired session to sign-in", async () => {
    vi.mocked(apiGet).mockRejectedValueOnce(new ApiRequestError(401, "unauthenticated", "Sign in"));
    await expect(donorGet(projectPath)).rejects.toThrow("/login");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("lets the page error boundary handle service failures", async () => {
    const error = new ApiRequestError(500, "internal_error", "Unavailable");
    vi.mocked(apiGet).mockRejectedValueOnce(error);
    await expect(donorGet(projectPath)).rejects.toBe(error);
    expect(redirect).not.toHaveBeenCalled();
  });
});
