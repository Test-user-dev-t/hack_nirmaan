"use client";

import { LanePageError } from "@/components/reviews/lane-page-error";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <LanePageError reset={reset} title="Could not load progress updates" />;
}
