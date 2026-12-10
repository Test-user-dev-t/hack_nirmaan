import { cn } from "@/lib/utils";

/**
 * Nirmaan mark: three rising blocks ("nirmaan" means building), in brand blue with a warm top block.
 * Decorative; the wordmark beside it carries the name.
 */
export function NirmaanMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#4f46e5" />
      <rect x="6" y="18" width="6" height="8" rx="1.5" fill="#c7d2fe" />
      <rect x="13" y="12" width="6" height="14" rx="1.5" fill="#ffffff" />
      <rect x="20" y="6" width="6" height="20" rx="1.5" fill="#fbbf24" />
    </svg>
  );
}

/** Mark plus "Nirmaan" and a small product line. `tone` is the background it sits on. */
export function NirmaanLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light" | "auto"; size?: "md" | "lg" }) {
  return (
    <span className="flex items-center gap-2.5">
      <NirmaanMark className={size === "lg" ? "h-10 w-10" : "h-8 w-8"} />
      <span className="leading-tight">
        <span className={cn("block font-bold tracking-tight", size === "lg" ? "text-xl" : "text-[15px]", tone === "dark" ? "text-white" : tone === "auto" ? "text-ink" : "text-slate-900")}>
          Nirmaan
        </span>
        <span className={cn("block text-[11px] font-medium uppercase tracking-[0.12em]", tone === "dark" ? "text-blue-200/80" : tone === "auto" ? "text-ink-3" : "text-slate-500")}>
          ImpactHub
        </span>
      </span>
    </span>
  );
}
