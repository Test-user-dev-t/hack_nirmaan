import { ImageResponse } from "next/og";
import { MarkImage } from "@/components/brand/mark-image";

/*
 * App icons for the install manifest, drawn at request time so there are no binary files to keep in
 * step with the logo: /icons/192, /icons/512 and /icons/maskable (512, logo inside the safe circle
 * Android crops to).
 */
const ICONS: Record<string, { size: number; padding: number; radius: number }> = {
  "192": { size: 192, padding: 0, radius: 0.22 },
  "512": { size: 512, padding: 0, radius: 0.22 },
  maskable: { size: 512, padding: 104, radius: 0 },
};

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const icon = ICONS[name.replace(/\.png$/, "")];
  if (!icon) return new Response("Not found", { status: 404 });
  const art =
    icon.padding > 0 ? (
      <div style={{ width: icon.size, height: icon.size, display: "flex", background: "#1d4ed8" }}>
        <MarkImage size={icon.size} padding={icon.padding} radius={0} />
      </div>
    ) : (
      <MarkImage size={icon.size} radius={icon.radius} />
    );
  return new ImageResponse(art, {
    width: icon.size,
    height: icon.size,
    headers: { "Cache-Control": "public, max-age=86400, immutable" },
  });
}
