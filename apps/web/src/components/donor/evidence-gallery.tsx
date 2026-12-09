"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { formatDate, type DonorPhoto } from "@nirman/shared";
import { CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { DonorPanel } from "./portal-ui";

function EvidencePhoto({ photo }: { photo: DonorPhoto }) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="overflow-hidden rounded-lg border border-border bg-background">
      <div className="relative aspect-[16/10] bg-muted">
        {failed ? (
          <p className="flex h-full items-center justify-center p-2 text-center text-sm text-muted-foreground">
            Photo unavailable
          </p>
        ) : (
          <Image
            src={photo.url}
            alt={photo.caption || "Approved field photo"}
            referrerPolicy="no-referrer"
            fill
            unoptimized
            className="object-cover"
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <figcaption className="space-y-1 border-t border-border p-3">
        <p className="break-words text-sm font-semibold">{photo.caption || "Field photo"}</p>
        <time dateTime={photo.date} className="block text-xs text-muted-foreground tabular-nums">{formatDate(photo.date)}</time>
      </figcaption>
    </figure>
  );
}

export function EvidenceGallery({ photos }: { photos: DonorPhoto[] }) {
  return (
    <DonorPanel id="evidence" title="Approved field evidence">
      <CardContent className="px-4 sm:px-5">
        {photos.length === 0 ? (
          <EmptyState icon={ImageIcon} title="No photos available" description="Approved photos appear here once consent has been verified." />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {photos.map((photo) => <li key={photo.id}><EvidencePhoto key={photo.url} photo={photo} /></li>)}
          </ul>
        )}
      </CardContent>
    </DonorPanel>
  );
}
