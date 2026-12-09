/**
 * The Nirmaan mark drawn for generated images (app icons, the share card). Plain inline styles,
 * because these render through next/og, not the browser.
 */
export function MarkImage({ size, padding = 0, radius = 0.25 }: { size: number; padding?: number; radius?: number }) {
  const inner = size - padding * 2;
  const unit = inner / 32;
  const block = (x: number, y: number, h: number, color: string) => (
    <div
      style={{
        position: "absolute",
        left: padding + x * unit,
        top: padding + y * unit,
        width: 6 * unit,
        height: h * unit,
        borderRadius: 1.5 * unit,
        background: color,
      }}
    />
  );
  return (
    <div style={{ position: "relative", width: size, height: size, display: "flex", background: "#1d4ed8", borderRadius: size * radius }}>
      {block(6, 18, 8, "#bfdbfe")}
      {block(13, 12, 14, "#ffffff")}
      {block(20, 6, 20, "#fbbf24")}
    </div>
  );
}
