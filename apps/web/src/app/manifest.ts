import type { MetadataRoute } from "next";

/** Makes the app installable to a phone's home screen or a desktop dock. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Nirmaan ImpactHub",
    short_name: "ImpactHub",
    description: "Track Nirmaan's CSR projects from field activity to funder report.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f6f7f9",
    theme_color: "#4f46e5",
    lang: "en-IN",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Dashboard", url: "/dashboard" },
      { name: "Projects", url: "/projects" },
      { name: "Review queue", url: "/reviews" },
    ],
  };
}
