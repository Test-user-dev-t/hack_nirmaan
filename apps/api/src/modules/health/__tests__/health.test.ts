import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockQueryRaw = vi.fn();

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  },
}));

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 when Postgres responds", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    const { createApp } = await import("@/app");

    const response = await request(createApp()).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      database: "ok",
    });
  });

  it("returns 503 when Postgres is unreachable", async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error("connection refused"));
    const { createApp } = await import("@/app");

    const response = await request(createApp()).get("/api/health");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "error",
      database: "unreachable",
    });
  });
});
