import type { PortalPhoto } from "./types";

export function PhotoGallery({ photos, empty }: { photos: PortalPhoto[]; empty: string }) {
  if (!photos.length) return <p className="text-sm text-slate-600">{empty}</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
      {photos.map((photo) => (
        <li key={photo.id} className="min-w-0 print:break-inside-avoid">
          <figure className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived Blob URL */}
            <img src={photo.url} alt={photo.caption} loading="eager" className="aspect-[4/3] w-full object-contain" />
            <figcaption className="px-3 py-2 text-sm text-slate-700 [overflow-wrap:anywhere]">{photo.caption}</figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
