import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { loadChangeRequest } from "./request-detail-data";

vi.mock("@/lib/api-server", () => ({ apiGet: vi.fn() }));

const api = vi.mocked(apiGet);
const request = { id: "request-1", projectId: "project-1", status: "FORWARDED_TO_DONOR" };
const missing = new ApiRequestError(404, "not_found", "Request not found");
const forbidden = new ApiRequestError(403, "forbidden", "Access denied");

describe("change request detail", () => {
  beforeEach(() => api.mockReset());

  it("loads an individual request directly when that endpoint is available", async () => {
    api.mockResolvedValueOnce({ request });
    await expect(loadChangeRequest("request-1")).resolves.toEqual({ state: "ready", data: request });
    expect(api).toHaveBeenCalledWith("/api/requests/request-1");
  });

  it("finds a request on the next page of the R2 project list", async () => {
    api.mockRejectedValueOnce(missing)
      .mockResolvedValueOnce({ items: [], page: { nextCursor: "next" } })
      .mockResolvedValueOnce({ items: [request] });
    await expect(loadChangeRequest("request-1", "project-1")).resolves.toEqual({ state: "ready", data: request });
    expect(api).toHaveBeenNthCalledWith(3, "/api/requests?projectId=project-1&limit=100&cursor=next");
  });

  it("preserves permission denial from the project-scoped list", async () => {
    api.mockRejectedValueOnce(missing).mockRejectedValueOnce(forbidden);
    await expect(loadChangeRequest("request-1", "project-1")).resolves.toEqual({ state: "forbidden" });
  });
});
