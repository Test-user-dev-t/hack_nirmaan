"use client";

import { Download } from "lucide-react";
import { usePwa } from "./pwa-provider";

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, install } = usePwa();
  if (!canInstall) return null;
  return (
    <button
      type="button"
      onClick={() => void install()}
      aria-label="Install ImpactHub"
      title="Install ImpactHub"
      className={compact
        ? "inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50"
        : "mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50"}
    >
      <Download className="h-[18px] w-[18px]" aria-hidden="true" />
      {compact ? <span className="sr-only">Install ImpactHub</span> : "Install ImpactHub"}
    </button>
  );
}
