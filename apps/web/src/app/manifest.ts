import type { MetadataRoute } from "next";
import { pwaColors } from "@/lib/pwa";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Nirmaan ImpactHub",
    short_name: "ImpactHub",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: pwaColors.theme,
    background_color: pwaColors.background,
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/pwa/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
