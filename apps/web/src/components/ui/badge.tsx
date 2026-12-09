import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary-muted text-primary ring-ring",
        secondary: "bg-muted text-muted-foreground ring-border",
        outline: "bg-card text-muted-foreground ring-border",
        success: "bg-success-muted text-success ring-success",
        warning: "bg-warning-muted text-warning-text ring-warning-text",
        danger: "bg-destructive-muted text-destructive ring-destructive",
        info: "bg-info-muted text-info ring-info",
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
