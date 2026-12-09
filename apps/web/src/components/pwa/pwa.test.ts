import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";

const origin = "https://impacthub.test";
const worker = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

function loadWorker() {
  const handlers = new Map<string, (event: object) => void>();
  const network = vi.fn<typeof fetch>();
  const cache = { match: vi.fn().mockResolvedValue(undefined), put: vi.fn().mockResolvedValue(undefined) };
  const caches = {
    open: vi.fn().mockResolvedValue(cache),
    match: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(true),
  };
  const claim = vi.fn().mockResolvedValue(undefined);

  runInNewContext(worker, {
    URL,
    Response,
    caches,
    fetch: network,
    self: {
      location: { origin },
      clients: { claim },
      addEventListener: (name: string, handler: (event: object) => void) => handlers.set(name, handler),
    },
  });

  function lifecycle(name: "install" | "activate") {
    const waitUntil = vi.fn<(lifetime: Promise<void>) => void>();
    handlers.get(name)?.({ waitUntil });
    return waitUntil.mock.calls[0][0];
  }

  function request(path: string, mode = "cors", method = "GET") {
    const respondWith = vi.fn<(response: Promise<Response>) => void>();
    const request = { url: new URL(path, origin).href, mode, method, headers: new Headers() };
    handlers.get("fetch")?.({ request, respondWith });
    return respondWith.mock.calls[0]?.[0];
  }

  return { lifecycle, request, network, cache, caches, claim };
}

describe("PWA manifest", () => {
  it("ships install icons for both purposes in both required sizes", () => {
    expect(manifest()).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone" });
    expect(manifest().icons?.map(({ purpose, sizes }) => `${purpose}:${sizes}`).sort()).toEqual([
      "any:192x192", "any:512x512", "maskable:192x192", "maskable:512x512",
    ]);
    for (const { src, sizes } of manifest().icons ?? []) {
      const png = readFileSync(new URL(`../../../public${src}`, import.meta.url));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
    }
  });
});

describe("PWA service worker", () => {
  it("precaches the public offline page and assets, then cleans up previous ImpactHub caches", async () => {
    const { lifecycle, network, cache, caches, claim } = loadWorker();
    const stylesheet = `${origin}/_next/static/css/offline.css`;
    network.mockResolvedValueOnce(new Response(
      `<link rel="stylesheet" href="/_next/static/css/offline.css"><script src="/api/me"></script>`,
      { headers: { "Content-Type": "text/html" } },
    ));
    network.mockImplementation(async (path) => new Response("asset", {
      headers: { "Content-Type": path === stylesheet ? "text/css" : "image/png" },
    }));

    await lifecycle("install");

    expect(cache.put.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining([
      "/offline", stylesheet, "/pwa/apple-touch-icon.png",
    ]));
    expect(network.mock.calls.some(([path]) => path === "/api/me")).toBe(false);
    expect(network.mock.calls.every(([, options]) => options?.credentials === "omit")).toBe(true);

    const [active] = caches.open.mock.calls[0];
    caches.keys.mockResolvedValue([active, "nirmaan-impacthub-pwa-old", "other-app"]);

    await lifecycle("activate");

    expect(caches.delete.mock.calls).toEqual([["nirmaan-impacthub-pwa-old"]]);
    expect(claim).toHaveBeenCalledOnce();
  });

  it("uses the network for documents and preserves permission errors", async () => {
    const { request, network, caches, cache } = loadWorker();
    network.mockResolvedValueOnce(new Response("Forbidden", { status: 403 }));
    network.mockRejectedValueOnce(new TypeError("offline"));
    caches.match.mockResolvedValue(new Response("You’re offline"));

    expect((await request("/dashboard", "navigate"))?.status).toBe(403);
    expect(caches.match).not.toHaveBeenCalled();
    expect(await (await request("/dashboard", "navigate"))?.text()).toBe("You’re offline");
    expect(caches.match).toHaveBeenCalledWith("/offline", expect.objectContaining({ cacheName: expect.any(String) }));
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("serves static hits from cache and skips JSON, API, and mutation requests", async () => {
    const { request, network, cache } = loadWorker();
    cache.match.mockResolvedValueOnce(new Response("cached stylesheet"));
    expect(await (await request("/_next/static/main.css"))?.text()).toBe("cached stylesheet");
    expect(network).not.toHaveBeenCalled();

    network.mockResolvedValueOnce(new Response("{}", { headers: { "Content-Type": "application/json" } }));
    expect(await (await request("/_next/static/data.json"))?.text()).toBe("{}");
    expect(network).toHaveBeenCalledWith(expect.any(Object), { credentials: "omit" });
    expect(cache.put).not.toHaveBeenCalled();
    expect(request("/api/auth/sign-out", "cors", "POST")).toBeUndefined();
    expect(request("/api/me", "navigate")).toBeUndefined();
    expect(request("/dashboard?_rsc=test")).toBeUndefined();
    expect(request("https://elsewhere.test/_next/static/main.css")).toBeUndefined();
    expect(network).toHaveBeenCalledOnce();
  });
});
