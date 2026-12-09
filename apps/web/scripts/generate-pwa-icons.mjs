import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Use Next.js's installed image processor to regenerate the committed PNGs.
const directory = new URL("../public/pwa/", import.meta.url);
const source = await readFile(new URL("icon.svg", directory), "utf8");
const square = source.replace(/(<rect\b[^>]*?) rx="\d+"/, "$1");

for (const size of [192, 512]) {
  await render(source, size, `icon-${size}.png`);
  await render(square, size, `maskable-${size}.png`);
}
await render(square, 180, "apple-touch-icon.png");

function render(svg, size, name) {
  return sharp(Buffer.from(svg)).resize(size, size).png().toFile(fileURLToPath(new URL(name, directory)));
}
