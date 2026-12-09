import { cn } from "@/lib/utils";
import Image from "next/image";

/**
 * Nirmaan mark: three rising blocks ("nirmaan" means building), in forest green with a warm top block.
 * Decorative; the wordmark beside it carries the name.
 */
export function NirmaanMark({ className }: { className?: string }) {
  return <Image src="/icons/nirmaan-192.png" alt="" width={192} height={192} className={cn("h-8 w-8", className)} />;
}

/** Official Nirmaan wordmark with the ImpactHub product label. */
export function NirmaanLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light"; size?: "md" | "lg" }) {
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="rounded-md bg-white px-1.5 py-1">
        <Image src="/brand/nirmaan-logo.png" alt="Nirmaan Organization" width={size === "lg" ? 140 : 116} height={size === "lg" ? 57 : 47} priority />
      </span>
      <span className={cn("text-[10px] font-semibold uppercase tracking-[0.14em]", tone === "dark" ? "text-white/85" : "text-slate-600")}>
        CSR ImpactHub
      </span>
    </span>
  );
}
