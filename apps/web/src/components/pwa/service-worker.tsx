"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds only, so `next dev` hot reload is never served stale files. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app works without it; installing and the offline page are extras.
    });
  }, []);
  return null;
}
