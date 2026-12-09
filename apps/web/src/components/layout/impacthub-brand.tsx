import { Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

export function ImpactHubBrand({ inverse = false, compact = false }: { inverse?: boolean; compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg",
        inverse ? "bg-brand-panel text-brand-foreground" : "bg-primary text-primary-foreground",
      )}>
        <Leaf className="size-[18px]" aria-hidden="true" />
      </span>
      <span className={cn("min-w-0", compact && "sr-only")}>
        <span className="block truncate text-sm font-semibold leading-5">Nirmaan ImpactHub</span>
        <span className={cn("block truncate text-[11px] font-medium leading-4", inverse ? "text-brand-muted-foreground" : "text-muted-foreground")}>
          CSR Impact Platform
        </span>
      </span>
    </span>
  );
}
