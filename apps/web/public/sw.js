/*
 * Nirmaan ImpactHub service worker. Plain JavaScript, no build step.
 *
 * Privacy first: pages and /api responses carry project data, so they are never cached (a
 * shared phone must not show the last person's projects). Only the offline page, the hashed
 * build files under /_next/static and the app icons are kept.
 */
const CACHE = "impacthub-v1";
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icons/192", "/icons/512"];

/** "page": network, offline page if that fails. "static": cache first. "skip": browser default. */
function strategyFor(url, request) {
  if (request.method !== "GET" || url.origin !== self.location.origin) return "skip";
  if (url.pathname.startsWith("/api/")) return "skip";
  if (request.mode === "navigate") return "page";
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) return "static";
  return "skip";
}
self.strategyFor = strategyFor;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("impacthub-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const strategy = strategyFor(new URL(event.request.url), event.request);
  if (strategy === "page") {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
  } else if (strategy === "static") {
    event.respondWith(
      caches.match(event.request).then(
        (hit) =>
          hit ||
          fetch(event.request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
