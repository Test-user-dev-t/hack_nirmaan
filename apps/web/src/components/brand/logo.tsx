import { cn } from "@/lib/utils";

/**
 * Nirmaan mark: deep forest-green tile with serif "N" and warm gold accent dot.
 * Decorative; the wordmark beside it carries the name.
 */
export function NirmaanMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={cn("h-8 w-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="10" fill="#245d48" />
      <text
        x="15.5"
        y="25.5"
        textAnchor="middle"
        fill="#fffdf5"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontWeight="700"
        fontSize="22"
      >
        N
      </text>
      <circle cx="27.5" cy="11.5" r="2.75" fill="#d8be8d" />
    </svg>
  );
}

/** Mark plus "nirmaan" and "CSR workspace". `tone` is the background it sits on. */
export function NirmaanLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light" | "auto"; size?: "md" | "lg" }) {
  return (
    <span className="flex items-center gap-2.5">
      <NirmaanMark className={size === "lg" ? "h-10 w-10" : "h-8 w-8"} />
      <span className="leading-tight">
        <span
          className={cn(
            "block font-bold tracking-tight",
            size === "lg" ? "text-xl" : "text-[16px]",
            tone === "dark" ? "text-[#fffdf5]" : tone === "auto" ? "text-ink" : "text-[#232d28]"
          )}
        >
          nirmaan
        </span>
        <span
          className={cn(
            "block text-[10px] font-medium uppercase tracking-[0.12em]",
            tone === "dark" ? "text-[#d8be8d]" : tone === "auto" ? "text-ink-3" : "text-[#636e65]"
          )}
        >
          CSR workspace
        </span>
      </span>
    </span>
  );
}
