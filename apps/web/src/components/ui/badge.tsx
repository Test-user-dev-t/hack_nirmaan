import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-brand-soft text-brand-ink ring-brand/20",
        secondary: "bg-surface-2 text-ink-2 ring-line-strong/60",
        outline: "bg-surface text-ink-2 ring-line-strong",
        success: "bg-ok-soft text-ok-ink ring-ok/25",
        warning: "bg-warn-soft text-warn-ink ring-warn/30",
        danger: "bg-bad-soft text-bad-ink ring-bad/25",
        quiet: "bg-quiet-soft text-quiet-ink ring-quiet/25",
        info: "bg-info-soft text-info-ink ring-info/25",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

/** Status/role pill. Pair colour with a word or icon; never colour alone. */
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
