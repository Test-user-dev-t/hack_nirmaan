const CACHE_PREFIX = "nirmaan-impacthub-pwa-";
// Bump this version whenever the offline page or its precached assets change.
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const OFFLINE_PAGE = "/offline";
const ICONS = new Set([
  "/pwa/icon.svg",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/maskable-192.png",
  "/pwa/maskable-512.png",
  "/pwa/apple-touch-icon.png",
]);
const STATIC_CONTENT_TYPE = /^(?:image\/|font\/|text\/(?:css|javascript)\b|application\/(?:javascript|x-javascript|font-))/i;

function isPublicStaticAsset(url) {
  return url.origin === self.location.origin
    && (url.pathname.startsWith("/_next/static/") || ICONS.has(url.pathname));
}

function isCacheableAsset(response) {
  return response.status === 200
    && !response.redirected
    && STATIC_CONTENT_TYPE.test(response.headers.get("content-type") ?? "")
    && !/\b(?:private|no-store)\b/i.test(response.headers.get("cache-control") ?? "");
}

async function precache() {
  const options = { credentials: "omit", cache: "reload", redirect: "error" };
  const offline = await fetch(OFFLINE_PAGE, options);
  if (!offline.ok || !offline.headers.get("content-type")?.startsWith("text/html")) {
    throw new Error("Could not load the offline page.");
  }

  // Next.js fingerprints the stylesheet, scripts and font preloads in the offline page.
  const html = await offline.clone().text();
  const assets = new Set(ICONS);
  for (const [, path] of html.matchAll(/\b(?:href|src)="(\/_next\/static\/[^"<>]+)"/g)) {
    const url = new URL(path.replaceAll("&amp;", "&"), self.location.origin);
    if (isPublicStaticAsset(url)) assets.add(url.href);
  }

  const cache = await caches.open(CACHE_NAME);
  await Promise.all([...assets].map(async (path) => {
    const asset = await fetch(path, options);
    if (!isCacheableAsset(asset)) throw new Error(`Could not load offline asset ${path}.`);
    await cache.put(path, asset);
  }));
  await cache.put(OFFLINE_PAGE, offline);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME).catch(() => undefined);
  const cached = await cache?.match(request).catch(() => undefined);
  if (cached) return cached;

  const response = await fetch(request, { credentials: "omit" });
  if (cache && isCacheableAsset(response)) {
    await cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match(OFFLINE_PAGE, { cacheName: CACHE_NAME }).catch(() => undefined);
    return offline ?? new Response("You’re offline. Reconnect and try again.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || /^\/api(?:\/|$)/i.test(url.pathname)) return;

  if (isPublicStaticAsset(url) && !request.headers.has("range")) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  }
});
