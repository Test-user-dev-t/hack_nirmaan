/**
 * The Nirmaan mark drawn for generated images (app icons, the share card): forest-green tile, "N",
 * gold dot, the same art as app/icon.svg. Plain inline styles, because these render through next/og,
 * not the browser.
 */
export function MarkImage({ size, padding = 0, radius = 0.25 }: { size: number; padding?: number; radius?: number }) {
  const inner = size - padding * 2;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#245d48",
        borderRadius: size * radius,
      }}
    >
      <svg width={inner} height={inner} viewBox="0 0 64 64">
        <path d="M16 46V18h5l22 25V18h5v28h-5L21 22v24z" fill="#faf8ef" />
        <circle cx="48" cy="12" r="3" fill="#d3b77b" />
      </svg>
    </div>
  );
}
