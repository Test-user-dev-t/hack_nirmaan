import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => ({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // The database tests share one Postgres and truncate it.
    fileParallelism: false,
    // Real environment variables win over the repo-root .env.
    env: loadEnv(mode, here("../../"), ""),
  },
  resolve: {
    alias: { "@": here("./src") },
  },
}));
