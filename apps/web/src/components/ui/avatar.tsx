import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const SIZES = { sm: "h-8 w-8 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-11 w-11 text-sm" } as const;
const TONES = { light: "bg-brand-soft text-brand-ink", dark: "bg-indigo-500/20 text-indigo-200" } as const;

/** A person's initials in a circle. Decorative: the name is always written next to it. */
export function Avatar({ name, size = "md", tone = "light", className }: { name: string; size?: keyof typeof SIZES; tone?: keyof typeof TONES; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold", SIZES[size], TONES[tone], className)} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
