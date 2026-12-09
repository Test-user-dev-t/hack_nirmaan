import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/*
 * The browser only ever talks to the web app; /api/* is passed on to the API, so cookies stay
 * same-origin. Next.js resolves this rewrite at BUILD time: set API_URL when building the image.
 */
const apiUrl = (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  transpilePackages: ["@nirman/shared"],
  async redirects() {
    return [{ source: "/donor/:path*", destination: "/portal/:path*", permanent: false }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
