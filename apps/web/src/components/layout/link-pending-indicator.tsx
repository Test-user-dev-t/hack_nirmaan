"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircle } from "lucide-react";

/** Small in-link progress cue while Next.js resolves that destination. */
export function LinkPendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="ml-auto inline-flex items-center" role="status" aria-label="Loading page">
      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      <span className="sr-only">Loading page</span>
    </span>
  ) : null;
}
