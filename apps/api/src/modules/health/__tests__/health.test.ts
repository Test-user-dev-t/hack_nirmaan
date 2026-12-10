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

describe("liveness and readiness", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const { setShuttingDown } = await import("@/modules/health/routes");
    setShuttingDown(false);
  });

  it("answers liveness without touching the database", async () => {
    const { createApp } = await import("@/app");

    const response = await request(createApp()).get("/health/live");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
    // The whole point: a database blip must not restart the container.
    expect(mockQueryRaw).not.toHaveBeenCalled();
  });

  it("fails readiness while Postgres is unreachable", async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error("connection refused"));
    const { createApp } = await import("@/app");

    const response = await request(createApp()).get("/health/ready");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "error", database: "unreachable" });
  });

  it("fails readiness while draining but stays live", async () => {
    const { setShuttingDown } = await import("@/modules/health/routes");
    const { createApp } = await import("@/app");
    const app = createApp();
    setShuttingDown(true);

    const ready = await request(app).get("/health/ready");
    expect(ready.status).toBe(503);
    expect(ready.body.status).toBe("draining");

    const live = await request(app).get("/health/live");
    expect(live.status).toBe(200);
  });
});
