import { ImageResponse } from "next/og";
import { MarkImage } from "@/components/brand/mark-image";

export const alt = "Nirmaan ImpactHub";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The one share card for every link. It never shows project names or figures, because a link
 * pasted into a chat would otherwise leak them to anyone who sees the preview.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #1e1b4b 0%, #3730a3 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <MarkImage size={96} />
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: -2 }}>Nirmaan ImpactHub</div>
          <div style={{ fontSize: 32, color: "#c7d2fe" }}>From field activity to a funder report you can trust.</div>
        </div>
        <div style={{ display: "flex", height: 8, width: 160, background: "#fbbf24", borderRadius: 4 }} />
      </div>
    ),
    size
  );
}
