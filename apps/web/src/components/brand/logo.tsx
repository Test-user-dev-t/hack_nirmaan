import { cn } from "@/lib/utils";
import Image from "next/image";

/**
 * Nirmaan app mark.
 * Decorative; the wordmark beside it carries the name.
 */
export function NirmaanMark({ className }: { className?: string }) {
  return <Image src="/icons/nirmaan-192.png" alt="" width={192} height={192} className={cn("h-8 w-8", className)} />;
}

/** Official Nirmaan wordmark with the ImpactHub product label. */
export function NirmaanLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light" | "auto"; size?: "sm" | "md" | "lg" }) {
  const dimensions = { sm: { width: 92, height: 38 }, md: { width: 116, height: 47 }, lg: { width: 140, height: 57 } };
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="rounded-md bg-white px-1.5 py-1">
        <Image src="/brand/nirmaan-logo.png" alt="Nirmaan Organization" {...dimensions[size]} priority />
      </span>
      <span className={cn("text-[10px] font-semibold uppercase tracking-[0.14em]", tone === "dark" ? "text-white/85" : tone === "auto" ? "text-ink-3" : "text-slate-600")}>
        CSR ImpactHub
      </span>
    </span>
  );
}
