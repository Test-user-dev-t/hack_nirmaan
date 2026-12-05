// Bundles the API into dist/server.js and the reminders worker into dist/worker.js. Workspace source is inlined; npm packages stay external.
import { readFileSync } from "node:fs";
import { build } from "esbuild";

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const external = Object.keys(manifest.dependencies).filter((name) => name !== "@nirman/shared");

await build({
  entryPoints: ["src/server.ts", "src/worker.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  tsconfig: "tsconfig.json",
  external,
  sourcemap: true,
});
