import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../apps/web/src/app/globals.css", import.meta.url), "utf8");

function readTokens(selector) {
  const block = css.match(new RegExp(`^\\s*${selector}\\s*\\{([^}]+)\\}`, "m"))?.[1];
  if (!block) throw new Error(`Missing palette for ${selector}`);
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)]
    .map(([, name, value]) => [name, value.trim()]));
}

function resolveColor(tokens, name, seen = []) {
  if (seen.includes(name)) throw new Error(`Circular color token --${name}`);
  const value = tokens[name];
  const alias = value?.match(/^var\(--([\w-]+)\)$/)?.[1];
  if (alias) return resolveColor(tokens, alias, [...seen, name]);
  if (!value || !/^#[\da-f]{6}$/i.test(value)) {
    throw new Error(`Expected a six-digit sRGB color for --${name}, found ${value}`);
  }
  return value;
}

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((channel) => {
    const srgb = Number.parseInt(channel, 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground, background) {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const neutralSurfaces = ["background", "card", "muted", "sidebar"];
const tintedSurfaces = ["primary-muted", "destructive-muted", "success-muted", "warning-muted", "info-muted"];
const textPairs = [
  ...["foreground", "card-foreground", "muted-foreground", "primary", "secondary",
    "destructive", "success", "warning-text", "info"].map((ink) => [
    ink, [...neutralSurfaces, ...tintedSurfaces],
  ]),
  ["primary-foreground", ["primary", "primary-hover"]],
  ["secondary-foreground", ["secondary"]],
  ["accent-foreground", ["accent"]],
  ["destructive-foreground", ["destructive", "destructive-hover"]],
  ["success-foreground", ["success"]],
  ["warning-foreground", ["warning", "warning-hover"]],
  ["info-foreground", ["info"]],
  ["sidebar-foreground", ["sidebar", "sidebar-accent"]],
  ["sidebar-primary-foreground", ["sidebar-primary"]],
  ["sidebar-accent-foreground", ["sidebar-accent"]],
  ["brand-foreground", ["brand", "brand-panel"]],
  ["brand-muted-foreground", ["brand", "brand-panel"]],
  ["overlay-foreground", ["overlay", "brand-panel"]],
];

const graphicalPairs = [
  ...["border", "ring"].map((ink) => [ink, [...neutralSurfaces, ...tintedSurfaces]]),
  ...["chart-1", "chart-2", "chart-3", "chart-4", "chart-5",
    "primary", "primary-hover", "destructive", "destructive-hover"].map((ink) => [ink, neutralSurfaces]),
  ["sidebar-border", ["sidebar", "background", "sidebar-accent"]],
  ["sidebar-ring", ["sidebar", "sidebar-accent"]],
  ["brand-border", ["brand", "brand-panel"]],
  ["accent", ["brand"]],
  ["warning", ["brand"]],
  ["brand-border", ["overlay"]],
  ["brand-panel", ["brand-border"]],
];

const light = readTokens(":root");
const dark = { ...light, ...readTokens("\\.dark") };

let total = 0;
const failures = [];
for (const [mode, tokens] of Object.entries({ light, dark })) {
  for (const [minimum, pairs] of [[4.5, textPairs], [3, graphicalPairs]]) {
    for (const [foreground, backgrounds] of pairs) {
      for (const background of backgrounds) {
        const ratio = contrast(resolveColor(tokens, foreground), resolveColor(tokens, background));
        total += 1;
        if (ratio < minimum) {
          failures.push(`${mode}: --${foreground} on --${background} is ${ratio.toFixed(2)}:1 (minimum ${minimum}:1)`);
        }
      }
    }
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`WCAG 2.2 AA contrast passed for ${total} token pairs across light and dark.`);
}
