import { cn } from "@/lib/utils";

/**
 * Nirmaan mark: three rising blocks ("nirmaan" means building), in Nirmaan civic blue with an amber peak.
 * Decorative; the wordmark beside it carries the name.
 */
export function NirmaanMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#1d4ed8" />
      <rect x="6" y="18" width="6" height="8" rx="1.5" fill="#bfdbfe" />
      <rect x="13" y="12" width="6" height="14" rx="1.5" fill="#ffffff" />
      <rect x="20" y="6" width="6" height="20" rx="1.5" fill="#fbbf24" />
    </svg>
  );
}

/** Mark plus "Nirmaan ImpactHub". `tone` matches the dark sidebar or light canvas. */
export function NirmaanLogo({ tone = "dark", size = "md", compact = false }: { tone?: "dark" | "light"; size?: "md" | "lg"; compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <NirmaanMark className={size === "lg" ? "h-10 w-10 shrink-0" : "h-8 w-8 shrink-0"} />
      {compact ? null : (
        <span className="min-w-0 leading-tight">
          <span className={cn("block truncate font-bold tracking-tight", size === "lg" ? "text-xl" : "text-[15px]", tone === "dark" ? "text-white" : "text-slate-900")}>
            Nirmaan
          </span>
          <span className={cn("block truncate text-[10px] font-semibold uppercase tracking-[0.14em]", tone === "dark" ? "text-blue-200/80" : "text-slate-500")}>
            ImpactHub · CSR
          </span>
        </span>
      )}
    </span>
  );
}
