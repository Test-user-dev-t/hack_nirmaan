"use client";

import { useEffect } from "react";
import type { WorkCounts } from "@/components/layout/nav-items";

export function WorkCountSync({ counts: { reviews, checks, expenses } }: { counts: WorkCounts }) {
  useEffect(() => {
    window.dispatchEvent(new Event("nirmaan:work-updated"));
  }, [reviews, checks, expenses]);
  return null;
}
