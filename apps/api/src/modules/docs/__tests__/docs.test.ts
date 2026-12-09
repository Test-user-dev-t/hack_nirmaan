import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "@/app";

const base = { ...process.env, TRUST_PROXY: "false" };
const on = createApp({ ...base, ENABLE_API_DOCS: "true" });
const off = createApp({ ...base, ENABLE_API_DOCS: undefined });

describe("live API docs", () => {
  it("do not exist unless switched on, so a normal deployment shows nothing", async () => {
    for (const path of ["/api/openapi.json", "/api/docs/", "/api/docs/swagger-ui-bundle.js"]) {
      expect((await request(off).get(path)).status).toBe(404);
    }
    expect((await request(createApp({ ...base, ENABLE_API_DOCS: "yes" })).get("/api/openapi.json")).status).toBe(404);
  });

  it("serve the route list as JSON, relative to wherever the page was opened", async () => {
    const res = await request(on).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body.openapi).toMatch(/^3\./);
    expect(res.body.servers).toEqual([{ url: "/" }]);
    for (const path of ["/api/health", "/api/auth/sign-in/email", "/api/notifications", "/api/projects", "/api/donor/reports"]) {
      expect(res.body.paths[path]).toBeDefined();
    }
  });

  it("serve Swagger UI from our own files, with nothing loaded from another website", async () => {
    const page = await request(on).get("/api/docs/");
    expect(page.status).toBe(200);
    expect(page.headers["content-type"]).toMatch(/text\/html/);
    expect(page.text).not.toMatch(/(src|href)=["']https?:\/\//i);
    expect((await request(on).get("/api/docs")).status).toBe(301);
    expect((await request(on).get("/api/docs/swagger-ui-bundle.js")).status).toBe(200);
    expect((await request(on).get("/api/docs/swagger-ui.css")).status).toBe(200);
    const init = await request(on).get("/api/docs/swagger-initializer.js");
    expect(init.text).toContain('url: "/api/openapi.json"');
    expect(init.text).not.toMatch(/https?:\/\//);
  });

  it("do not open anything else: files outside the UI folder are not served, and the API still needs a sign-in", async () => {
    expect((await request(on).get("/api/docs/package.json")).status).not.toBe(500);
    expect((await request(on).get("/api/docs/..%2f..%2f..%2fpackage.json")).status).toBeGreaterThanOrEqual(400);
    expect((await request(on).get("/api/docs/../../.env")).status).toBeGreaterThanOrEqual(400);
    expect((await request(on).get("/api/projects")).status).toBe(401);
    expect((await request(on).get("/api/notifications")).status).toBe(401);
  });

  it("never lists secrets or example credentials", async () => {
    const text = (await request(on).get("/api/openapi.json")).text;
    expect(text).not.toMatch(/NirmanDemo|BETTER_AUTH_SECRET|AccountKey|postgresql:\/\//i);
  });
});
