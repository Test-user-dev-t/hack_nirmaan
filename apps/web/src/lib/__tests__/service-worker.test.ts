import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Strategy = (url: URL, request: { method: string; mode: string }) => string;

/** Loads public/sw.js with a fake worker scope and returns its routing rule. */
function loadStrategy(): Strategy {
  const source = readFileSync(fileURLToPath(new URL("../../../public/sw.js", import.meta.url)), "utf8");
  const scope: Record<string, unknown> = { location: new URL("https://app.example.org/"), addEventListener: () => {} };
  new Function("self", "caches", "fetch", source)(scope, {}, () => {});
  return scope.strategyFor as Strategy;
}

const route = loadStrategy();
const at = (path: string) => new URL(path, "https://app.example.org");

describe("service worker routing", () => {
  it("never caches API calls or pages with project data", () => {
    expect(route(at("/api/projects"), { method: "GET", mode: "cors" })).toBe("skip");
    expect(route(at("/api/projects"), { method: "GET", mode: "navigate" })).toBe("skip");
    expect(route(at("/projects/abc"), { method: "GET", mode: "navigate" })).toBe("page");
  });

  it("caches only hashed build files and icons", () => {
    expect(route(at("/_next/static/chunks/a.js"), { method: "GET", mode: "no-cors" })).toBe("static");
    expect(route(at("/icons/192"), { method: "GET", mode: "no-cors" })).toBe("static");
    expect(route(at("/opengraph-image"), { method: "GET", mode: "no-cors" })).toBe("skip");
  });

  it("leaves writes and other sites alone", () => {
    expect(route(at("/_next/static/a.js"), { method: "POST", mode: "cors" })).toBe("skip");
    expect(route(new URL("https://cdn.example.com/x.js"), { method: "GET", mode: "no-cors" })).toBe("skip");
  });
});
