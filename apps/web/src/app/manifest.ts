import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Nirmaan ImpactHub",
    short_name: "ImpactHub",
    description: "CSR project activity and progress tracking for Nirmaan",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f5f8fc",
    theme_color: "#003c7a",
    lang: "en-IN",
    shortcuts: [
      { name: "Dashboard", url: "/dashboard" },
      { name: "Projects", url: "/projects" },
      { name: "Review queue", url: "/reviews" },
    ],
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/nirmaan-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/nirmaan-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/nirmaan-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
